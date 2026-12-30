import {
  bindUpdates,
  parseDismissedUpdate,
  startUpdateChecks,
  type DismissedUpdate
} from '@bitdrop/domain'
import { bridgeApi, hasBridge } from '../api/bridgeApi'

const KEY = 'bitdrop.update.dismissed'

function readDismissed(): DismissedUpdate | null {
  try {
    return parseDismissedUpdate(window.localStorage.getItem(KEY))
  } catch {
    return null
  }
}

function writeDismissed(dismissed: DismissedUpdate): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(dismissed))
  } catch (error) {
    console.warn('updates: saving the dismissed version failed', error)
  }
}

export function startUpdates(): void {
  if (!hasBridge() || bridgeApi.platform() !== 'win32') return
  bindUpdates({
    platform: 'windows',
    currentVersion: bridgeApi.pkg().version,
    fetchManifest: () => bridgeApi.fetchUpdateManifest(),
    download: (update) => bridgeApi.downloadUpdate(update.version),
    install: () => bridgeApi.installUpdate(),
    readDismissed,
    writeDismissed
  })
  startUpdateChecks()
}

export const updateViewOptions = {
  installLabelKey: 'common:update.restart',
  installMessageKey: 'common:update.restartMessage',
  installFailedKey: 'common:update.restartFailed'
}
