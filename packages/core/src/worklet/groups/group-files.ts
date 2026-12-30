import fs from 'bare-fs'
import type { LocalFile } from './group-store'

const RENAME_ATTEMPTS = 6
const RENAME_RETRY_MS = 250
const BUSY_CODES = new Set(['EBUSY', 'EPERM', 'EACCES'])

export function errorCode(err: unknown): string | null {
  const code = (err as NodeJS.ErrnoException | null)?.code
  return typeof code === 'string' ? code : null
}

export async function describeFile(
  path: string
): Promise<{ size: number; mtimeMs: number } | null> {
  try {
    const stats = await fs.promises.stat(path)
    return stats.isFile() ? { size: stats.size, mtimeMs: Math.floor(stats.mtimeMs) } : null
  } catch {
    return null
  }
}

export async function isUnchanged(file: LocalFile): Promise<boolean> {
  if (file.path === null) return false
  const current = await describeFile(file.path)
  return current !== null && current.size === file.size && current.mtimeMs === file.mtimeMs
}

export async function deleteQuietly(path: string): Promise<void> {
  try {
    await fs.promises.unlink(path)
  } catch (err) {
    if (errorCode(err) !== 'ENOENT') console.warn('groups: could not delete a file', err)
  }
}

export async function moveFile(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.promises.rename(from, to)
      return
    } catch (err) {
      if (!BUSY_CODES.has(errorCode(err) ?? '') || attempt >= RENAME_ATTEMPTS) throw err
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_MS))
    }
  }
}
