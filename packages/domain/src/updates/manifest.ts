import { isReleaseVersion, releaseDownloadUrl } from '@bitdrop/core'
import { isNewerVersion } from '../version'

export type UpdatePlatform = 'android' | 'windows'

export interface AppUpdate {
  version: string
  url: string
  size: number
  sha256: string
}

const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const SHA256 = /^[a-f0-9]{64}$/

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid update manifest')
  }
  return value as Record<string, unknown>
}

export function findUpdate(
  manifest: unknown,
  platform: UpdatePlatform,
  currentVersion: string
): AppUpdate | null {
  const entry = asRecord(manifest)[platform]
  if (entry === undefined) return null

  const { version, file, size, sha256 } = asRecord(entry)
  if (
    !isReleaseVersion(version) ||
    typeof file !== 'string' ||
    !FILE_NAME.test(file) ||
    typeof size !== 'number' ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    typeof sha256 !== 'string' ||
    !SHA256.test(sha256)
  ) {
    throw new Error('Invalid update manifest')
  }

  if (!isNewerVersion(version, currentVersion)) return null
  return { version, url: `${releaseDownloadUrl(version)}/${file}`, size, sha256 }
}
