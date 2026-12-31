import { spawn } from 'child_process'
import { createHash } from 'crypto'
import { app, net, shell } from 'electron'
import fs from 'fs'
import path from 'path'
import { UPDATE_MANIFEST_URL, isReleaseVersion, releaseDownloadUrl } from '@bitdrop/core'
import { isWindows } from 'which-runtime'

const CHECK_TIMEOUT_MS = 20 * 1000
const STALL_TIMEOUT_MS = 60 * 1000
const MAX_SETUP_BYTES = 1024 ** 3
const SETUP_FILE = 'Bitdrop-Setup.exe'
const SETUP_ARGS = ['/SILENT', '/NORESTART', '/appupdate=1']

export interface AppUpdater {
  fetchManifest: () => Promise<unknown>
  download: (version: unknown) => Promise<'ready' | 'external'>
  install: () => Promise<void>
}

interface UpdaterOptions {
  beforeInstall: () => void
  appDir?: string
}

interface SetupFile {
  size: number
  sha256: string
}

function isInstalled(appDir: string): boolean {
  return (
    isWindows &&
    (fs.existsSync(path.join(appDir, 'unins000.exe')) ||
      fs.existsSync(path.join(appDir, '..', 'Update.exe')))
  )
}

function readSetupFile(manifest: unknown, version: string): SetupFile {
  const windows = (manifest as { windows?: Record<string, unknown> } | null)?.windows
  const { size, sha256 } = windows ?? {}
  if (
    windows?.version !== version ||
    windows.file !== SETUP_FILE ||
    typeof size !== 'number' ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > MAX_SETUP_BYTES ||
    typeof sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(sha256)
  ) {
    throw new Error('The release has no matching Windows installer')
  }
  return { size, sha256 }
}

async function saveSetup(url: string, target: string, expected: SetupFile): Promise<void> {
  const controller = new AbortController()
  const stall = setTimeout(() => controller.abort(), STALL_TIMEOUT_MS)
  const hash = createHash('sha256')
  let received = 0
  let file: fs.promises.FileHandle | null = null

  try {
    const response = await net.fetch(url, { credentials: 'omit', signal: controller.signal })
    if (!response.ok || !response.body) throw new Error(`Download answered ${response.status}`)

    file = await fs.promises.open(target, 'w')
    const reader = response.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      stall.refresh()
      received += value.byteLength
      if (received > expected.size) {
        await reader.cancel()
        throw new Error('The installer is larger than expected')
      }
      hash.update(value)
      await file.writeFile(value)
    }
  } finally {
    clearTimeout(stall)
    await file?.close()
  }

  if (received !== expected.size || hash.digest('hex') !== expected.sha256) {
    throw new Error('The installer does not match the release')
  }
}

function startSetup(setup: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(setup, SETUP_ARGS, { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

export function createUpdater({
  beforeInstall,
  appDir = path.dirname(process.execPath)
}: UpdaterOptions): AppUpdater {
  let downloading: Promise<'ready' | 'external'> | null = null
  let setup: string | null = null

  async function fetchManifest(): Promise<unknown> {
    const response = await net.fetch(UPDATE_MANIFEST_URL, {
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS)
    })
    if (!response.ok) throw new Error(`Update check answered ${response.status}`)
    return response.json()
  }

  async function runDownload(version: string): Promise<'ready' | 'external'> {
    const url = `${releaseDownloadUrl(version)}/${SETUP_FILE}`
    if (!isInstalled(appDir)) {
      await shell.openExternal(url)
      return 'external'
    }

    const expected = readSetupFile(await fetchManifest(), version)
    const dir = path.join(app.getPath('temp'), 'bitdrop-update')
    setup = null
    await fs.promises.rm(dir, { recursive: true, force: true })
    await fs.promises.mkdir(dir, { recursive: true })
    try {
      const target = path.join(dir, SETUP_FILE)
      await saveSetup(url, target, expected)
      setup = target
    } catch (error) {
      await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {})
      throw error
    }
    return 'ready'
  }

  async function download(version: unknown): Promise<'ready' | 'external'> {
    if (!isReleaseVersion(version)) throw new Error('Invalid release version')
    downloading ??= runDownload(version).finally(() => {
      downloading = null
    })
    return downloading
  }

  async function install(): Promise<void> {
    if (!setup) throw new Error('No update has been downloaded')
    await startSetup(setup)
    beforeInstall()
    app.quit()
  }

  return { fetchManifest, download, install }
}
