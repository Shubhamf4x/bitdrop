import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { findUpdate, type AppUpdate } from './manifest'
import {
  bindUpdates,
  checkForUpdates,
  dismissUpdatePrompt,
  downloadUpdate,
  installUpdate,
  parseDismissedUpdate,
  updateStore,
  type DismissedUpdate,
  type UpdatePort
} from './updateStore'
import { describeUpdate } from './updateView'

const sha256 = 'a'.repeat(64)
const entry = { version: '1.2.0', file: 'Bitdrop.apk', size: 1024 ** 2, sha256 }
const manifest = { android: entry }

describe('findUpdate', () => {
  it('returns a newer release with a url on the release page', () => {
    expect(findUpdate(manifest, 'android', '1.1.9')).toEqual({
      version: '1.2.0',
      url: 'https://github.com/Shubhamf4x/bitdrop/releases/download/v1.2.0/Bitdrop.apk',
      size: 1024 ** 2,
      sha256
    })
  })

  it('ignores the same and older releases', () => {
    expect(findUpdate(manifest, 'android', '1.2.0')).toBeNull()
    expect(findUpdate(manifest, 'android', '1.10.0')).toBeNull()
  })

  it('ignores a release without a build for this platform', () => {
    expect(findUpdate(manifest, 'windows', '1.0.0')).toBeNull()
  })

  it.each([
    null,
    [],
    'text',
    { android: null },
    { android: { ...entry, version: '1.2' } },
    { android: { ...entry, version: '../1.2.0' } },
    { android: { ...entry, file: '../evil.apk' } },
    { android: { ...entry, file: 'https://example.com/a.apk' } },
    { android: { ...entry, size: 0 } },
    { android: { ...entry, sha256: 'nope' } }
  ])('rejects a malformed manifest %#', (value) => {
    expect(() => findUpdate(value, 'android', '1.0.0')).toThrow('Invalid update manifest')
  })
})

describe('update flow', () => {
  let dismissed: DismissedUpdate | null
  let port: UpdatePort

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    dismissed = null
    port = {
      platform: 'android',
      currentVersion: '1.0.0',
      fetchManifest: vi.fn(async () => manifest as unknown),
      download: vi.fn(async (_update: AppUpdate, onProgress: (fraction: number) => void) => {
        onProgress(0.5)
        return 'ready' as const
      }),
      install: vi.fn(async () => {}),
      readDismissed: () => dismissed,
      writeDismissed: (value) => {
        dismissed = value
      }
    }
    bindUpdates(port)
  })

  afterEach(() => {
    bindUpdates(null)
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('goes from check to install', async () => {
    await checkForUpdates({ manual: false })
    expect(updateStore.getState()).toMatchObject({ phase: 'available', prompt: 'auto' })
    await downloadUpdate()
    expect(updateStore.getState()).toMatchObject({ phase: 'ready', failure: null })
    await installUpdate()
    expect(port.install).toHaveBeenCalledOnce()
    expect(updateStore.getState().phase).toBe('ready')
  })

  it('does not install before a download finished', async () => {
    await checkForUpdates({ manual: true })
    await installUpdate()
    expect(port.install).not.toHaveBeenCalled()
  })

  it('reports up to date without a prompt', async () => {
    port.currentVersion = '1.2.0'
    await checkForUpdates({ manual: true })
    expect(updateStore.getState()).toMatchObject({ phase: 'upToDate', prompt: 'closed' })
  })

  it('waits three days before asking about a dismissed version again', async () => {
    await checkForUpdates({ manual: false })
    dismissUpdatePrompt()
    await checkForUpdates({ manual: false })
    expect(updateStore.getState().prompt).toBe('closed')
    vi.advanceTimersByTime(3 * 24 * 60 * 60 * 1000)
    await checkForUpdates({ manual: false })
    expect(updateStore.getState().prompt).toBe('auto')
  })

  it('always answers a manual check', async () => {
    await checkForUpdates({ manual: false })
    dismissUpdatePrompt()
    await checkForUpdates({ manual: true })
    expect(updateStore.getState().prompt).toBe('manual')
  })

  it('shows a failed check only when the user asked for it', async () => {
    port.fetchManifest = async () => {
      throw new Error('offline')
    }
    await checkForUpdates({ manual: false })
    expect(updateStore.getState()).toMatchObject({ phase: 'idle', failure: null })
    await checkForUpdates({ manual: true })
    expect(updateStore.getState()).toMatchObject({ phase: 'idle', failure: 'check' })
  })

  it('can retry a failed download', async () => {
    await checkForUpdates({ manual: true })
    const working = port.download
    port.download = async () => {
      throw new Error('cut off')
    }
    await downloadUpdate()
    expect(updateStore.getState()).toMatchObject({ phase: 'available', failure: 'download' })
    port.download = working
    await downloadUpdate()
    expect(updateStore.getState()).toMatchObject({ phase: 'ready', failure: null })
  })

  it('ignores a second check while one is running', async () => {
    await Promise.all([checkForUpdates({ manual: true }), checkForUpdates({ manual: true })])
    expect(port.fetchManifest).toHaveBeenCalledOnce()
  })
})

describe('describeUpdate', () => {
  const update: AppUpdate = { version: '1.2.0', url: 'https://x', size: 1024 ** 2, sha256 }
  const options = {
    installLabelKey: 'install',
    installMessageKey: 'message',
    installFailedKey: 'failed',
    transferActive: false
  }
  const state = { phase: 'ready', update, progress: null, failure: null, prompt: 'auto' } as const

  it('blocks installing while files are moving', () => {
    expect(describeUpdate(state, (key) => key, options).actionDisabled).toBe(false)
    expect(describeUpdate(state, (key) => key, { ...options, transferActive: true })).toMatchObject(
      { actionDisabled: true, message: 'common:update.finishTransfer' }
    )
  })

  it('shows a percentage only when progress is known', () => {
    const downloading = { ...state, phase: 'downloading' } as const
    expect(describeUpdate(downloading, (key) => key, options).progressLabel).toBe(
      'common:update.downloading'
    )
    expect(
      describeUpdate({ ...downloading, progress: 0.429 }, (key) => key, options).progressLabel
    ).toBe('common:update.downloading 42%')
  })
})

describe('parseDismissedUpdate', () => {
  it('survives damaged storage', () => {
    expect(parseDismissedUpdate(null)).toBeNull()
    expect(parseDismissedUpdate('{')).toBeNull()
    expect(parseDismissedUpdate('null')).toBeNull()
    expect(parseDismissedUpdate('{"version":"1.0.0","at":5}')).toEqual({ version: '1.0.0', at: 5 })
  })
})
