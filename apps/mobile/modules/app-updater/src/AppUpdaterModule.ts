import { requireOptionalNativeModule } from 'expo-modules-core'

export interface UpdateDownload {
  state: 'running' | 'done' | 'failed'
  bytes: number
  reason: number
}

interface AppUpdaterNativeModule {
  allowed: boolean
  start(url: string, version: string, title: string): Promise<void>
  read(version: string): Promise<UpdateDownload>
  verify(version: string, sha256: string): Promise<boolean>
  install(version: string): Promise<void>
  clearInstalled(currentVersion: string): Promise<void>
}

const nativeModule = requireOptionalNativeModule<AppUpdaterNativeModule>('AppUpdater')

function requireModule(): AppUpdaterNativeModule {
  if (!nativeModule) throw new Error('AppUpdater is only available on Android')
  return nativeModule
}

export function isAppUpdaterAvailable(): boolean {
  return nativeModule?.allowed === true
}

export function startUpdateDownload(url: string, version: string, title: string): Promise<void> {
  return requireModule().start(url, version, title)
}

export function readUpdateDownload(version: string): Promise<UpdateDownload> {
  return requireModule().read(version)
}

export function verifyDownloadedUpdate(version: string, sha256: string): Promise<boolean> {
  return requireModule().verify(version, sha256)
}

export function installDownloadedUpdate(version: string): Promise<void> {
  return requireModule().install(version)
}

export function clearInstalledUpdate(currentVersion: string): Promise<void> {
  return requireModule().clearInstalled(currentVersion)
}
