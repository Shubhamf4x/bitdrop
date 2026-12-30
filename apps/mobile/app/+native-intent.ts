import { isGroupLink, isPairUrl } from '@bitdrop/domain'
import { getShareExtensionKey } from 'expo-share-intent'

const JOIN_PATH = /\/join\/[a-fA-F0-9]{64}/

export function redirectSystemPath({
  path,
  initial
}: {
  path: string
  initial: boolean
}): string | null {
  const home = initial ? '/' : null
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) return '/'
    if (isGroupLink(path)) return '/groups'
    if (isPairUrl(path)) return null
    if (JOIN_PATH.test(path)) return '/receive'
    return home
  } catch {
    return home
  }
}
