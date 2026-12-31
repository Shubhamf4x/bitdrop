import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GroupFileView, GroupView, RendererTransferEvent } from '@bitdrop/core'
import { bindTransferApi } from '../transfer/binding'
import {
  applyGroupEvent,
  createGroup,
  downloadGroupFile,
  getDownloadableFiles,
  getGroupActivity,
  getGroupFileRow,
  getGroupReportUrl,
  groupStore,
  keepLoadingGroups,
  loadGroups,
  offerGroupLink,
  onGroupFileSaved,
  openGroup,
  putGroup,
  setGroups,
  shareToGroup
} from '.'

const t = ((key: string, options?: { count?: number }) =>
  options?.count === undefined ? key : `${key}:${options.count}`) as never

function file(overrides: Partial<GroupFileView> = {}): GroupFileView {
  return {
    id: 'f1',
    name: 'a.bin',
    size: 1000,
    at: 1,
    authorKey: 'k',
    authorName: 'Sam',
    isMine: false,
    sources: 1,
    state: 'none',
    received: 0,
    sharing: false,
    openPath: null,
    failure: null,
    ...overrides
  }
}

function group(overrides: Partial<GroupView> = {}): GroupView {
  return {
    id: 'g1',
    name: 'Friends',
    link: 'bitdrop://group/x',
    status: 'active',
    isOwner: false,
    onlineCount: 1,
    unread: 0,
    createdAt: 1,
    members: [],
    files: [file()],
    ...overrides
  }
}

let emit: (event: RendererTransferEvent) => void
let unbind: () => void
let worker: Record<string, ReturnType<typeof vi.fn>>

beforeEach(() => {
  worker = {
    peersList: vi.fn(() => Promise.resolve([])),
    groupsList: vi.fn(() => Promise.resolve({ groups: [group()], profileName: 'Me' })),
    groupCreate: vi.fn(() => Promise.resolve(group({ id: 'g2', createdAt: 5 }))),
    groupShare: vi.fn(({ files }) => Promise.resolve({ added: files.length, failed: [] })),
    groupDownload: vi.fn(() => Promise.resolve())
  }
  unbind = bindTransferApi(
    {
      worker: worker as never,
      startP2P: () => Promise.resolve(),
      onTransferEvent: (listener: (event: RendererTransferEvent) => void) => {
        emit = listener
        return () => {}
      }
    } as never,
    { onError: () => {} }
  )
})

afterEach(() => {
  unbind()
  groupStore.setState(groupStore.getInitialState(), true)
})

describe('reporting', () => {
  it('writes an email with the details, safely encoded', () => {
    const url = getGroupReportUrl(group({ name: 'A & B?' }), {
      file: file({ name: 'x&cc=a@b.c.bin' })
    })
    const [address, query] = url.split('?')
    expect(address).toMatch(/^mailto:[^@]+@[^@]+$/)
    const params = new URLSearchParams(query)
    expect([...params.keys()]).toEqual(['subject', 'body'])
    expect(params.get('body')).toContain('Group: A & B?')
    expect(params.get('body')).toContain('File: x&cc=a@b.c.bin')
  })

  it('offers it for files from other people only', () => {
    expect(getGroupFileRow(t, group(), file()).canReport).toBe(true)
    expect(getGroupFileRow(t, group(), file({ isMine: true })).canReport).toBe(false)
  })
})

describe('group store', () => {
  it('loads groups after the app connects and applies events from the worker', async () => {
    await vi.waitFor(() => expect(groupStore.getState().loaded).toBe(true))
    expect(groupStore.getState().profileName).toBe('Me')
    emit({ type: 'group-changed', group: group({ name: 'Renamed' }) })
    expect(groupStore.getState().groups.map(({ name }) => name)).toEqual(['Renamed'])
  })

  it('ignores group changes until the first list has arrived', () => {
    groupStore.setState(groupStore.getInitialState(), true)
    applyGroupEvent({ type: 'group-changed', group: group() })
    expect(groupStore.getState().groups).toEqual([])
  })

  it('keeps progress while a file downloads and drops it once settled', () => {
    setGroups([group({ files: [file({ state: 'downloading' })] })], '')
    applyGroupEvent({
      type: 'group-progress',
      groupId: 'g1',
      fileId: 'f1',
      state: 'downloading',
      received: 400
    })
    expect(getGroupActivity(groupStore.getState())).toMatchObject({ active: true, percent: 40 })
    applyGroupEvent({
      type: 'group-changed',
      group: group({ files: [file({ state: 'saved' })] })
    })
    expect(groupStore.getState().progress).toEqual({})
    expect(getGroupActivity(groupStore.getState()).active).toBe(false)
  })

  it('closes the open group when it is left', () => {
    setGroups([group()], '')
    openGroup('g1')
    applyGroupEvent({ type: 'group-left', groupId: 'g1' })
    expect(groupStore.getState()).toMatchObject({ groups: [], openGroupId: null })
  })

  it('shows an offered link even when another group is open', () => {
    openGroup('g1')
    offerGroupLink('bitdrop://group/y')
    expect(groupStore.getState()).toMatchObject({
      openGroupId: null,
      pendingLink: 'bitdrop://group/y'
    })
  })

  it('tells listeners about saved files', () => {
    const listener = vi.fn()
    const stop = onGroupFileSaved(listener)
    const saved = {
      type: 'group-file-saved',
      groupId: 'g1',
      fileId: 'f1',
      name: 'a.bin',
      path: '/a.bin'
    } as const
    applyGroupEvent(saved)
    stop()
    applyGroupEvent(saved)
    expect(listener).toHaveBeenCalledExactlyOnceWith(saved)
  })
})

describe('group file identity', () => {
  it('keeps unchanged files so their rows are not drawn again', () => {
    setGroups([group({ files: [file({ id: 'a' }), file({ id: 'b' })] })], '')
    const before = groupStore.getState().groups[0].files
    putGroup(group({ files: [file({ id: 'a' }), file({ id: 'b', sources: 9 })] }))
    const after = groupStore.getState().groups[0].files
    expect(after[0]).toBe(before[0])
    expect(after[1]).not.toBe(before[1])
    expect(after[1].sources).toBe(9)
  })
})

describe('loading groups', () => {
  beforeEach(async () => {
    vi.useFakeTimers()
    await vi.advanceTimersByTimeAsync(0)
    groupStore.setState(groupStore.getInitialState(), true)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('recovers when the first load fails, then stops asking', async () => {
    worker.groupsList.mockReset()
    worker.groupsList
      .mockRejectedValueOnce(new Error('not ready'))
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValue({ groups: [group()], profileName: 'Me' })
    await loadGroups()
    expect(groupStore.getState().loaded).toBe(false)

    const stop = keepLoadingGroups()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(groupStore.getState().loaded).toBe(true)
    const calls = worker.groupsList.mock.calls.length
    await vi.advanceTimersByTimeAsync(30_000)
    expect(worker.groupsList).toHaveBeenCalledTimes(calls)
    stop()
  })

  it('stops asking when it is no longer needed', async () => {
    worker.groupsList.mockReset()
    worker.groupsList.mockRejectedValue(new Error('not ready'))
    const stop = keepLoadingGroups()
    await vi.advanceTimersByTimeAsync(0)
    stop()
    const calls = worker.groupsList.mock.calls.length
    await vi.advanceTimersByTimeAsync(30_000)
    expect(worker.groupsList).toHaveBeenCalledTimes(calls)
  })
})

describe('group commands', () => {
  it('puts a new group first and reports failures without throwing', async () => {
    await loadGroups()
    await createGroup('New', 'Me')
    expect(groupStore.getState().groups.map(({ id }) => id)).toEqual(['g2', 'g1'])
    worker.groupCreate.mockRejectedValueOnce(new Error('no'))
    expect(await createGroup('New', 'Me')).toBeNull()
    worker.groupDownload.mockRejectedValueOnce(new Error('no'))
    expect(await downloadGroupFile('g1', 'f1', '/tmp')).toBe(false)
  })

  it('splits large selections and names the files that could not be added', async () => {
    const files = Array.from({ length: 150 }, (_, index) => ({
      path: `/f${index}`,
      name: `f${index}`
    }))
    worker.groupShare.mockResolvedValueOnce({ added: 99, failed: ['f3'] })
    worker.groupShare.mockRejectedValueOnce(new Error('no'))
    const { added, failed } = await shareToGroup('g1', files)
    expect(worker.groupShare).toHaveBeenCalledTimes(2)
    expect(added).toBe(99)
    expect(failed).toHaveLength(51)
    expect(groupStore.getState().sharing).toEqual({})
  })
})

describe('group file rows', () => {
  it.each([
    [{}, 'groups:file.available:1', 'download'],
    [{ sources: 0 }, 'groups:file.noneOnline', 'download'],
    [{ state: 'waiting', sources: 0 }, 'groups:file.waitingForSource', 'cancel'],
    [{ state: 'downloading', received: 250 }, '25%', 'cancel'],
    [{ state: 'checking' }, 'groups:file.checking', 'cancel'],
    [{ state: 'saved' }, 'groups:file.saved', 'open'],
    [{ state: 'saved', isMine: true }, 'groups:file.sharedByYou', null],
    [{ state: 'none', isMine: true, sources: 0 }, 'groups:file.notHere', null],
    [{ state: 'failed', failure: 'mismatch' }, 'groups:file.failedMismatch', 'retry']
  ] as const)('describes %o', (overrides, status, action) => {
    const row = getGroupFileRow(t, group(), file(overrides))
    expect(row.subtitle.endsWith(status)).toBe(true)
    expect(row.action).toBe(action)
  })

  it('lets only the sender or the owner remove a file', () => {
    expect(getGroupFileRow(t, group(), file()).canRemove).toBe(false)
    expect(getGroupFileRow(t, group({ isOwner: true }), file()).canRemove).toBe(true)
    expect(getGroupFileRow(t, group(), file({ isMine: true })).canRemove).toBe(true)
    expect(getGroupFileRow(t, group({ status: 'removed' }), file({ isMine: true })).canRemove).toBe(
      false
    )
  })

  it('offers only files that are not here yet', () => {
    const files = [
      file({ id: 'a' }),
      file({ id: 'b', isMine: true }),
      file({ id: 'c', state: 'saved' }),
      file({ id: 'd', state: 'failed' })
    ]
    expect(getDownloadableFiles(group({ files })).map(({ id }) => id)).toEqual(['a', 'd'])
  })
})
