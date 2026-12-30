export const UPDATE_REPOSITORY_URL = 'https://github.com/Shubhamf4x/bitdrop'
export const UPDATE_MANIFEST_URL = `${UPDATE_REPOSITORY_URL}/releases/latest/download/latest.json`

const RELEASE_VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/

export function isReleaseVersion(value: unknown): value is string {
  return typeof value === 'string' && RELEASE_VERSION.test(value)
}

export function releaseDownloadUrl(version: string): string {
  if (!isReleaseVersion(version)) throw new Error('Invalid release version')
  return `${UPDATE_REPOSITORY_URL}/releases/download/v${version}`
}
