import { beforeEach, describe, expect, it } from 'vitest'
import type { GroupFileView, GroupView, IncomingFileOffer, TransferRPC } from '@bitdrop/core'
import { formatFileSize } from '../format'
import { groupStore, putGroup } from '../groups/groupStore'
import { getGroupActivity } from '../groups/groupUi'
import { applyDownloadMessage, getDownloadRowDisplay } from '../receive/downloadModel'
import {
  acceptJoinOffer,
  dismissJoinOffer,
  joinOfferStore,
  offerJoinCode
} from '../receive/joinOffer'
import { derivePeerStatus, type PeerDownloadEvent } from '../send/shareModel'
import { getTransferActivity } from './activity'
import { bindTransferApi, type TransferApi } from './binding'
import { continueShare } from './commands'
import { keepRecentSamples, toProgressPercent } from './rate'
import { initialTransferSessionState, transferSessionReducer } from './reducer'
import { transferStore } from './store'

const CODE = 'a'.repeat(64)

function bindWorker(worker: Partial<TransferRPC>): void {
  bindTransferApi({
    worker: worker as TransferRPC,
    startP2P: () => Promise.resolve(),
    onTransferEvent: () => () => {}
  } as TransferApi)
}

const event = (overrides: Partial<PeerDownloadEvent>): PeerDownloadEvent => ({
  id: 'p:a',
  peerKey: 'p',
  fileName: 'a.bin',
  state: 'completed',
  bytesTransferred: 100,
  totalBytes: 100,
  updatedAt: 1,
  ...overrides
})

const offer = (id: string): IncomingFileOffer => ({
  id,
  transferId: 't',
  name: `${id}.bin`,
  path: `${id}.bin`,
  size: 100,
  kind: 'file'
})

beforeEach(() => {
  transferStore.setState(initialTransferSessionState)
  dismissJoinOffer()
  groupStore.setState(groupStore.getInitialState(), true)
})

describe('numbers', () => {
  it('shows 100% only when everything arrived', () => {
    expect(toProgressPercent(9_999, 10_000)).toBe(99)
    expect(toProgressPercent(10_000, 10_000)).toBe(100)
  })

  it('moves to the next size unit', () => {
    expect(formatFileSize(1024 ** 2 - 1)).toBe('1.0 MB')
    expect(formatFileSize(3 * 1024 ** 4)).toBe('3.0 TB')
  })

  it('forgets speed samples only when they are old', () => {
    const samples = { old: [{ bytes: 1, at: 0 }], fresh: [{ bytes: 1, at: 9_000 }] }
    expect(Object.keys(keepRecentSamples(samples, 10_000))).toEqual(['fresh'])
  })

  it('never moves group progress backwards when a file finishes', () => {
    const file = (id: string, overrides: Partial<GroupFileView>) =>
      ({
        id,
        size: 100,
        sources: 1,
        received: 0,
        state: 'downloading',
        ...overrides
      }) as GroupFileView
    const group = (files: GroupFileView[]) =>
      ({
        id: 'g',
        createdAt: 1,
        onlineCount: 1,
        unread: 0,
        members: [],
        files
      }) as unknown as GroupView
    putGroup(group([file('a', { received: 90 }), file('b', { received: 20 })]))
    const before = getGroupActivity(groupStore.getState()).percent
    putGroup(group([file('a', { state: 'saved' }), file('b', { received: 20 })]))
    expect(getGroupActivity(groupStore.getState()).percent).toBeGreaterThanOrEqual(before)
    putGroup(group([file('a', { state: 'saved' }), file('b', { state: 'saved' })]))
    expect(getGroupActivity(groupStore.getState()).active).toBe(false)
  })
})

describe('sender status', () => {
  it('keeps downloading while one of several files failed', () => {
    const events = [event({ state: 'failed' }), event({ id: 'p:b', state: 'progress' })]
    expect(derivePeerStatus(true, events, 3, 300).status).toBe('downloading')
    expect(derivePeerStatus(true, [events[0]], 3, 300).status).toBe('failed')
  })

  it('stops counting a device that left', () => {
    const activity = getTransferActivity({
      ...initialTransferSessionState,
      role: 'sender',
      draftPhase: 'ready',
      peerDownloads: { 'p:a': event({ state: 'progress', bytesTransferred: 30 }) },
      connectedPeers: { p: { peerKey: 'p', connectedAt: 1, disconnectedAt: 2 } }
    })
    expect(activity.phase).toBe('waiting')
  })
})

describe('failed downloads', () => {
  it('explains a full disk and does not retry by itself', () => {
    const states = applyDownloadMessage({}, 'a', {
      type: 'status',
      state: 'download-failed',
      failure: 'no-space',
      savedTo: '/x/a.bin'
    })
    expect(states.a.resumable).toBe(false)
    expect(getDownloadRowDisplay(offer('a'), states.a).status).toMatchObject({
      kind: 'failed',
      failure: 'no-space'
    })
  })

  it('drops fake offers when the real sender takes over', () => {
    const state = {
      ...initialTransferSessionState,
      role: 'receiver' as const,
      incomingFileOffers: [offer('fake')]
    }
    const next = transferSessionReducer(state, {
      type: 'transfer_ready',
      files: [offer('real')],
      replacesOffers: true
    })
    expect(next.incomingFileOffers.map(({ id }) => id)).toEqual(['real'])
    expect(Object.keys(next.receiveDownloadStates)).toEqual(['real'])
  })
})

describe('sharing files that cannot be read', () => {
  const files = [
    { path: '/a', name: 'a' },
    { path: '/b', name: 'b' }
  ] as Parameters<typeof continueShare>[0]

  const share = async (acceptedFiles: number, failedPaths: string[]) => {
    bindWorker({
      host: () => Promise.resolve({ topic: CODE }),
      shareFiles: () => Promise.resolve({ acceptedFiles, failedPaths }),
      disconnect: () => Promise.resolve({ state: 'disconnected' })
    })
    transferStore.setState({ selectedFiles: files, draftPhase: 'selected' })
    await continueShare(files)
    return transferStore.getState()
  }

  it('goes back to the selection when no file could be read', async () => {
    const state = await share(0, ['/a', '/b'])
    expect(state.role).toBeNull()
    expect(state.draftPhase).not.toBe('ready')
    expect(state.selectedFiles).toHaveLength(2)
    expect(state.errorCode).toBe('files_unreadable')
  })

  it('leaves out the files that failed', async () => {
    const state = await share(1, ['/b'])
    expect(state.draftPhase).toBe('ready')
    expect(state.uploadItems.map(({ path }) => path)).toEqual(['/a'])
    expect(state.errorCode).toBe('files_unreadable')
  })
})

describe('join links', () => {
  it('joins only after the person agrees', async () => {
    const joined: string[] = []
    bindWorker({
      join: (code) => {
        joined.push(code)
        return Promise.resolve({ state: 'joined' })
      }
    })
    expect(offerJoinCode(CODE)).toBe(true)
    expect(joined).toEqual([])
    await acceptJoinOffer()
    expect(joined).toEqual([CODE])
    expect(joinOfferStore.getState().code).toBeNull()
  })
})
