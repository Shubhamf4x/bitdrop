import { requireOptionalNativeModule } from 'expo-modules-core'

interface MediaStoreNativeModule {
  saveToDownloads(srcPath: string, fileName: string, mimeType: string): Promise<string>
  getReadablePath(contentUri: string): Promise<string | null>
  openContentUri(contentUri: string, mimeType: string): Promise<void>
  openDownloadsFolder(): Promise<void>
  openGallery(): Promise<void>
}

const nativeModule = requireOptionalNativeModule<MediaStoreNativeModule>('MediaStore')

function requireModule(): MediaStoreNativeModule {
  if (!nativeModule) throw new Error('MediaStore is only available on Android')
  return nativeModule
}

export function isMediaStoreAvailable(): boolean {
  return nativeModule != null
}

export function saveToDownloads(
  srcPath: string,
  fileName: string,
  mimeType: string
): Promise<string> {
  return requireModule().saveToDownloads(srcPath, fileName, mimeType)
}

export function getReadablePath(contentUri: string): Promise<string | null> {
  return requireModule().getReadablePath(contentUri)
}

export function openContentUri(contentUri: string, mimeType: string): Promise<void> {
  return requireModule().openContentUri(contentUri, mimeType)
}

export function openDownloadsFolder(): Promise<void> {
  return requireModule().openDownloadsFolder()
}

export function openGallery(): Promise<void> {
  return requireModule().openGallery()
}
