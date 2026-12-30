import Constants from 'expo-constants'
import { Directory, File, Paths } from 'expo-file-system'
import { UPDATE_MANIFEST_URL } from '@bitdrop/core'
import {
  bindUpdates,
  parseDismissedUpdate,
  startUpdateChecks,
  type AppUpdate,
  type DismissedUpdate
} from '@bitdrop/domain'
import {
  clearInstalledUpdate,
  installDownloadedUpdate,
  isAppUpdaterAvailable,
  readUpdateDownload,
  startUpdateDownload,
  verifyDownloadedUpdate
} from '@/modules/app-updater'

const DIRNAME = 'bitdrop'
const FILENAME = 'update.dismissed'
const POLL_MS = 700
const CHECK_TIMEOUT_MS = 20 * 1000

function dismissedFile(): File | null {
  if (!Paths.document?.uri) return null
  return new File(new Directory(Paths.document, DIRNAME), FILENAME)
}

function readDismissed(): DismissedUpdate | null {
  try {
    const file = dismissedFile()
    return file?.exists ? parseDismissedUpdate(file.textSync()) : null
  } catch {
    return null
  }
}

function writeDismissed(dismissed: DismissedUpdate): void {
  try {
    const dir = new Directory(Paths.document, DIRNAME)
    if (!dir.exists) dir.create({ idempotent: true, intermediates: true })
    dismissedFile()?.write(JSON.stringify(dismissed))
  } catch (err) {
    console.warn('updates: saving the dismissed version failed', err)
  }
}

async function fetchManifest(): Promise<unknown> {
  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS)
  try {
    const response = await fetch(UPDATE_MANIFEST_URL, {
      cache: 'no-store',
      credentials: 'omit',
      signal: abort.signal
    })
    if (!response.ok) throw new Error(`Update check answered ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}

async function download(
  update: AppUpdate,
  onProgress: (fraction: number) => void
): Promise<'ready'> {
  await startUpdateDownload(update.url, update.version, `Bitdrop ${update.version}`)
  for (;;) {
    const { state, bytes, reason } = await readUpdateDownload(update.version)
    if (state === 'failed') throw new Error(`Update download failed (${reason})`)
    onProgress(bytes / update.size)
    if (state === 'done') break
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
  if (!(await verifyDownloadedUpdate(update.version, update.sha256))) {
    throw new Error('The downloaded update did not match the release')
  }
  return 'ready'
}

export function startUpdates(): void {
  const currentVersion = Constants.expoConfig?.version
  if (!isAppUpdaterAvailable() || !currentVersion) return
  bindUpdates({
    platform: 'android',
    currentVersion,
    fetchManifest,
    download,
    install: (update) => installDownloadedUpdate(update.version),
    readDismissed,
    writeDismissed
  })
  clearInstalledUpdate(currentVersion).catch((err) => console.warn('updates: cleanup failed', err))
  startUpdateChecks()
}

export const updateViewOptions = {
  installLabelKey: 'common:update.install',
  installMessageKey: 'common:update.installMessage',
  installFailedKey: 'common:update.installFailed'
}
