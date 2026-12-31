import { createHash } from 'crypto'
import { EventEmitter } from 'events'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createUpdater } from './updater.js'

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  openExternal: vi.fn(async () => {}),
  quit: vi.fn(),
  spawn: vi.fn(),
  temp: ''
}))

vi.mock('electron', () => ({
  app: { getPath: () => mocks.temp, quit: mocks.quit },
  net: { fetch: mocks.fetch },
  shell: { openExternal: mocks.openExternal }
}))
vi.mock('child_process', () => ({ spawn: mocks.spawn }))
vi.mock('which-runtime', () => ({ isWindows: true }))

const setupUrl = 'https://github.com/Shubhamf4x/bitdrop/releases/download/v1.2.0/Bitdrop-Setup.exe'
const content = Buffer.from('the real installer')
const windows = {
  version: '1.2.0',
  file: 'Bitdrop-Setup.exe',
  size: content.length,
  sha256: createHash('sha256').update(content).digest('hex')
}

let appDir: string
let savedSetup: string

function release(manifest: unknown, body: Buffer = content) {
  mocks.fetch.mockImplementation(async (url: string) =>
    url.endsWith('latest.json') ? Response.json(manifest) : new Response(new Uint8Array(body))
  )
}

function startsWith(event: 'spawn' | 'error', payload?: Error) {
  mocks.spawn.mockImplementation(() => {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() })
    queueMicrotask(() => child.emit(event, payload))
    return child
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bitdrop-updater-'))
  appDir = path.join(mocks.temp, 'app')
  savedSetup = path.join(mocks.temp, 'bitdrop-update', 'Bitdrop-Setup.exe')
  fs.mkdirSync(appDir)
  fs.writeFileSync(path.join(appDir, 'unins000.exe'), '')
  release({ windows })
  startsWith('spawn')
})

afterEach(() => fs.rmSync(mocks.temp, { recursive: true, force: true }))

describe('desktop updater', () => {
  it('downloads the checked installer, starts it and then quits', async () => {
    const order: string[] = []
    mocks.quit.mockImplementation(() => order.push('quit'))
    const updater = createUpdater({ appDir, beforeInstall: () => order.push('before') })

    await expect(updater.download('1.2.0')).resolves.toBe('ready')
    expect(mocks.fetch).toHaveBeenLastCalledWith(setupUrl, expect.anything())
    expect(fs.readFileSync(savedSetup)).toEqual(content)

    await updater.install()
    expect(mocks.spawn).toHaveBeenCalledWith(
      savedSetup,
      ['/SILENT', '/NORESTART', '/appupdate=1'],
      expect.objectContaining({ detached: true })
    )
    expect(order).toEqual(['before', 'quit'])
  })

  it('moves an old install over with the same installer', async () => {
    fs.rmSync(path.join(appDir, 'unins000.exe'))
    fs.writeFileSync(path.join(mocks.temp, 'Update.exe'), '')
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0')).resolves.toBe('ready')
  })

  it.each([
    ['changed', Buffer.from('the fake installer')],
    ['cut short', content.subarray(0, 5)],
    ['too large', Buffer.concat([content, content])]
  ])('never keeps or runs an installer that was %s', async (_name, body) => {
    release({ windows }, body)
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0')).rejects.toThrow()
    expect(fs.existsSync(savedSetup)).toBe(false)
    await expect(updater.install()).rejects.toThrow('No update')
    expect(mocks.spawn).not.toHaveBeenCalled()
  })

  it.each([
    ['another version', { windows: { ...windows, version: '1.3.0' } }],
    ['another file', { windows: { ...windows, file: '../evil.exe' } }],
    ['no checksum', { windows: { ...windows, sha256: undefined } }],
    ['no Windows build', {}]
  ])('refuses a release with %s', async (_name, manifest) => {
    release(manifest)
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0')).rejects.toThrow('no matching')
  })

  it('can be retried after a failed download', async () => {
    mocks.fetch.mockRejectedValueOnce(new Error('offline'))
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0')).rejects.toThrow('offline')
    await expect(updater.download('1.2.0')).resolves.toBe('ready')
  })

  it('stays open when the installer cannot start', async () => {
    startsWith('error', new Error('blocked'))
    const beforeInstall = vi.fn()
    const updater = createUpdater({ appDir, beforeInstall })
    await updater.download('1.2.0')
    await expect(updater.install()).rejects.toThrow('blocked')
    expect(beforeInstall).not.toHaveBeenCalled()
    expect(mocks.quit).not.toHaveBeenCalled()
  })

  it('opens the installer download when the app was not installed', async () => {
    fs.rmSync(path.join(appDir, 'unins000.exe'))
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0')).resolves.toBe('external')
    expect(mocks.openExternal).toHaveBeenCalledWith(setupUrl)
    expect(mocks.fetch).not.toHaveBeenCalled()
  })

  it('rejects anything that is not a plain version', async () => {
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.download('1.2.0/../../evil')).rejects.toThrow('Invalid release version')
    await expect(updater.download({ version: '1.2.0' })).rejects.toThrow('Invalid release version')
  })

  it('reports a failed check', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404 })
    const updater = createUpdater({ appDir, beforeInstall: vi.fn() })
    await expect(updater.fetchManifest()).rejects.toThrow('404')
  })
})
