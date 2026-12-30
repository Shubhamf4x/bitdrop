import { Platform } from 'react-native'
import { onGroupFileSaved, reportGroupFileMoved, type SavedGroupFile } from '@bitdrop/domain'
import { getReadablePath, isMediaStoreAvailable } from '@/modules/media-store'
import { handleDownloadedFile } from './downloadHandlers'
import { IOS_PHOTOS_URL } from './openCompletedFile'

async function findReadablePath(contentUri: string): Promise<string | null> {
  if (!isMediaStoreAvailable()) return null
  try {
    return await getReadablePath(contentUri)
  } catch (error) {
    console.warn('groupFileRouting: no readable path', error)
    return null
  }
}

async function route({ groupId, fileId, name, path }: SavedGroupFile): Promise<void> {
  const { destination, localPath } = await handleDownloadedFile(path, name)
  if (localPath.startsWith('content://')) {
    await reportGroupFileMoved(groupId, fileId, await findReadablePath(localPath), localPath)
  } else if (destination === 'photos' && Platform.OS === 'ios') {
    await reportGroupFileMoved(groupId, fileId, null, IOS_PHOTOS_URL)
  }
}

export function startGroupFileRouting(): () => void {
  return onGroupFileSaved((file) => {
    route(file).catch((error: unknown) => console.error('groupFileRouting: failed', error))
  })
}
