import { autoUpdater, net, shell } from 'electron'
import fs from 'fs'
import path from 'path'
import { UPDATE_MANIFEST_URL, isReleaseVersion, releaseDownloadUrl } from '@bitdrop/core'
import { isWindows } from 'which-runtime'

const CHECK_TIMEOUT_MS = 20 * 1000
const SETUP_FILE = 'Bitdrop-Setup.exe'

export interface AppUpdater {
  fetchManifest: () => Promise<unknown>
  download: (version: unknown) => Promise<'ready' | 'external'>
  install: () => void
}

function isInstalledBySquirrel(): boolean {
  return isWindows && fs.existsSync(path.join(path.dirname(process.execPath), '..', 'Update.exe'))
}

function downloadWithSquirrel(feedUrl: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const settle = (finish: () => void) => () => {
      autoUpdater.removeListener('update-downloaded', onDownloaded)
      autoUpdater.removeListener('update-not-available', onMissing)
      autoUpdater.removeListener('error', onError)
      finish()
    }
    const onDownloaded = settle(resolve)
    const onMissing = settle(() => reject(new Error('The release has no newer Windows build')))
    const onError = (error: Error) => settle(() => reject(error))()

    autoUpdater.on('update-downloaded', onDownloaded)
    autoUpdater.on('update-not-available', onMissing)
    autoUpdater.on('error', onError)
    try {
      autoUpdater.setFeedURL({ url: feedUrl })
      autoUpdater.checkForUpdates()
    } catch (error) {
      onError(error as Error)
    }
  })
}

export function createUpdater({ beforeInstall }: { beforeInstall: () => void }): AppUpdater {
  let downloading: Promise<'ready' | 'external'> | null = null
  let downloaded = false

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
    const releaseUrl = releaseDownloadUrl(version)
    if (!isInstalledBySquirrel()) {
      await shell.openExternal(`${releaseUrl}/${SETUP_FILE}`)
      return 'external'
    }
    await downloadWithSquirrel(releaseUrl)
    downloaded = true
    return 'ready'
  }

  async function download(version: unknown): Promise<'ready' | 'external'> {
    if (!isReleaseVersion(version)) throw new Error('Invalid release version')
    downloading ??= runDownload(version).finally(() => {
      downloading = null
    })
    return downloading
  }

  function install(): void {
    if (!downloaded) throw new Error('No update has been downloaded')
    beforeInstall()
    autoUpdater.quitAndInstall()
  }

  return { fetchManifest, download, install }
}
