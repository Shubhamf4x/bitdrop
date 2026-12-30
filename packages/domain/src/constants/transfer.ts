import { MAX_FILES_PER_TRANSFER, MAX_TEXT_CONTENT_LEN } from '@bitdrop/core'

export const NATIVE_RELAY_MAX_BYTES = 1024 ** 3

export const NATIVE_RELAY_MAX_LABEL = `${NATIVE_RELAY_MAX_BYTES / 1024 ** 3} GB`

export function exceedsFileCountLimit(fileCount: number): boolean {
  return fileCount > MAX_FILES_PER_TRANSFER
}

export function exceedsTextContentLimit(content: string): boolean {
  return content.length > MAX_TEXT_CONTENT_LEN
}
