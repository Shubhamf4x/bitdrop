import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createUpdater } from './updater.js'

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  openExternal: vi.fn(async () => {}),
  existsSync: vi.fn(() => true),
  updater: null as unknown as EventEmitter & {
    setFeedURL: ReturnType<typeof vi.fn>
    checkForUpdates: ReturnType<typeof vi.fn>
    quitAndInstall: ReturnType<typeof vi.fn>
  }
}))

vi.mock('electron', async () => {
  const { EventEmitter } = await import('events')
  mocks.updater = Object.assign(new EventEmitter(), {
    setFeedURL: vi.fn(),
    checkForUpdates: vi.fn(),
    quitAndInstall: vi.fn()
  })
  return {
    autoUpdater: mocks.updater,
    net: { fetch: mocks.fetch },
    shell: { openExternal: mocks.openExternal }
  }
})
vi.mock('fs', () => ({ default: { existsSync: mocks.existsSync } }))
vi.mock('which-runtime', () => ({ isWindows: true }))

const releaseUrl = 'https://github.com/Shubhamf4x/bitdrop/releases/download/v1.2.0'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.updater.removeAllListeners()
  mocks.existsSync.mockReturnValue(true)
})

describe('desktop updater', () => {
  it('downloads from the release page and lets the window close before installing', async () => {
    const order: string[] = []
    mocks.updater.quitAndInstall.mockImplementation(() => order.push('quit'))
    const updater = createUpdater({ beforeInstall: () => order.push('before') })

    const download = updater.download('1.2.0')
    expect(mocks.updater.setFeedURL).toHaveBeenCalledWith({ url: releaseUrl })
    mocks.updater.emit('update-downloaded')
    await expect(download).resolves.toBe('ready')

    updater.install()
    expect(order).toEqual(['before', 'quit'])
  })

  it('refuses to install without a finished download', () => {
    const beforeInstall = vi.fn()
    expect(() => createUpdater({ beforeInstall }).install()).toThrow()
    expect(beforeInstall).not.toHaveBeenCalled()
    expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
  })

  it.each([
    ['error', new Error('offline')],
    ['update-not-available', undefined]
  ])('fails cleanly on %s and can be retried', async (event, payload) => {
    const updater = createUpdater({ beforeInstall: vi.fn() })
    const failed = updater.download('1.2.0')
    mocks.updater.emit(event, payload)
    await expect(failed).rejects.toThrow()
    expect(mocks.updater.listenerCount('update-downloaded')).toBe(0)

    const retried = updater.download('1.2.0')
    mocks.updater.emit('update-downloaded')
    await expect(retried).resolves.toBe('ready')
  })

  it('opens the installer download when the app was not installed', async () => {
    mocks.existsSync.mockReturnValue(false)
    const updater = createUpdater({ beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0')).resolves.toBe('external')
    expect(mocks.openExternal).toHaveBeenCalledWith(`${releaseUrl}/Bitdrop-Setup.exe`)
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
  })

  it('rejects anything that is not a plain version', async () => {
    const updater = createUpdater({ beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0/../../evil')).rejects.toThrow('Invalid release version')
    await expect(updater.download({ version: '1.2.0' })).rejects.toThrow('Invalid release version')
  })

  it('reports a failed check', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404 })
    await expect(createUpdater({ beforeInstall: vi.fn() }).fetchManifest()).rejects.toThrow('404')
  })
})
