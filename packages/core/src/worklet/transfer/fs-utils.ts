import fs from 'bare-fs'
import { getDirname } from './utils'

export function fileExists(filePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    ;(fs as unknown as { stat(p: string, cb: (e: unknown) => void): void }).stat(filePath, (err) =>
      resolve(!err)
    )
  })
}

export async function hasRoomFor(filePath: string, bytes: number): Promise<boolean> {
  let dir = getDirname(filePath)
  while (!(await fileExists(dir))) {
    const parent = getDirname(dir)
    if (parent === dir) return true
    dir = parent
  }
  try {
    const { bavail, bsize } = await fs.promises.statfs(dir)
    return bavail * bsize >= bytes
  } catch {
    return true
  }
}
