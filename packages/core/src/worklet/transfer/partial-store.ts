import fs from 'bare-fs'
import b4a from 'b4a'
import { discardPartial, partialPath } from '@bitdrop/drive'

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const MAX_ENTRIES = 500

export interface SavedPartial {
  finalPath: string
  bits: string
  received: number
  overwrite: boolean
  savedAt: number
}

function isSavedPartial(value: unknown): value is SavedPartial {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return (
    typeof v.finalPath === 'string' &&
    v.finalPath.length > 0 &&
    typeof v.bits === 'string' &&
    /^([0-9a-f]{2})*$/.test(v.bits) &&
    typeof v.received === 'number' &&
    typeof v.overwrite === 'boolean' &&
    typeof v.savedAt === 'number'
  )
}

export class PartialStore {
  private readonly filePath: string
  private readonly items = new Map<string, SavedPartial>()
  private loading: Promise<void> | null = null
  private writes: Promise<void> = Promise.resolve()

  constructor(filePath: string) {
    this.filePath = filePath
  }

  load(): Promise<void> {
    this.loading ??= this.readAll()
    return this.loading
  }

  async get(fileId: string): Promise<SavedPartial | null> {
    await this.load()
    return this.items.get(fileId) ?? null
  }

  async put(
    fileId: string,
    partial: { finalPath: string; bits: Uint8Array; received: number; overwrite: boolean }
  ): Promise<void> {
    await this.load()
    const part = await fs.promises.open(partialPath(partial.finalPath), 'r+')
    try {
      await part.sync()
    } finally {
      await part.close()
    }
    this.items.set(fileId, {
      ...partial,
      bits: b4a.toString(partial.bits, 'hex'),
      savedAt: Date.now()
    })
    await this.write()
  }

  async remove(fileId: string): Promise<void> {
    await this.load()
    if (this.items.delete(fileId)) await this.write()
  }

  private async readAll(): Promise<void> {
    let stored: unknown
    try {
      stored = JSON.parse(await fs.promises.readFile(this.filePath, 'utf8'))
    } catch {
      return
    }
    if (!stored || typeof stored !== 'object') return
    const entries = Object.entries(stored)
      .filter((entry): entry is [string, SavedPartial] => isSavedPartial(entry[1]))
      .sort(([, a], [, b]) => b.savedAt - a.savedAt)
    const oldest = Date.now() - MAX_AGE_MS
    let expired = 0
    for (const [fileId, partial] of entries) {
      if (partial.savedAt >= oldest && this.items.size < MAX_ENTRIES) {
        this.items.set(fileId, partial)
        continue
      }
      expired += 1
      await discardPartial(partial.finalPath)
    }
    if (expired > 0) await this.write()
  }

  private write(): Promise<void> {
    this.writes = this.writes
      .then(async () => {
        const text = JSON.stringify(Object.fromEntries(this.items))
        await fs.promises.writeFile(`${this.filePath}.tmp`, text, 'utf8')
        await fs.promises.rename(`${this.filePath}.tmp`, this.filePath)
      })
      .catch((err) => console.warn('PartialStore: could not save', err))
    return this.writes
  }
}
