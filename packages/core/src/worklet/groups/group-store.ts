import fs from 'bare-fs'
import { isValidHexKey } from '../transfer/utils'
import type { SignedRecord } from './records'
import type { GroupStatus } from './types'

export interface LocalFile {
  path: string | null
  openPath: string
  size: number
  mtimeMs: number
  owned: boolean
}

export interface StoredGroup {
  version: 1
  id: string
  ownerKey: string
  createdAt: number
  status: GroupStatus
  secret: string
  previousSecrets: string[]
  publicKey: string
  secretKey: string
  unread: string[]
  blocked?: string[]
  introducedBy?: Record<string, string>
  records: SignedRecord[]
  files: Record<string, LocalFile>
}

const GROUP_FILE = /^([0-9a-f]{64})\.json$/
const SECRET_KEY = /^[0-9a-f]{128}$/

function isLocalFile(value: unknown): value is LocalFile {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return (
    (v.path === null || typeof v.path === 'string') &&
    typeof v.openPath === 'string' &&
    typeof v.size === 'number' &&
    typeof v.mtimeMs === 'number' &&
    typeof v.owned === 'boolean'
  )
}

function isStoredGroup(value: unknown, id: string): value is StoredGroup {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return (
    v.version === 1 &&
    v.id === id &&
    isValidHexKey(v.ownerKey) &&
    isValidHexKey(v.secret) &&
    isValidHexKey(v.publicKey) &&
    typeof v.secretKey === 'string' &&
    SECRET_KEY.test(v.secretKey) &&
    typeof v.createdAt === 'number' &&
    (v.status === 'active' || v.status === 'removed' || v.status === 'expired') &&
    Array.isArray(v.previousSecrets) &&
    v.previousSecrets.every(isValidHexKey) &&
    Array.isArray(v.unread) &&
    (v.blocked === undefined || (Array.isArray(v.blocked) && v.blocked.every(isValidHexKey))) &&
    (v.introducedBy === undefined ||
      (!!v.introducedBy &&
        typeof v.introducedBy === 'object' &&
        Object.entries(v.introducedBy).every((pair) => pair.every(isValidHexKey)))) &&
    Array.isArray(v.records) &&
    !!v.files &&
    typeof v.files === 'object' &&
    Object.values(v.files).every(isLocalFile)
  )
}

export class GroupStore {
  private readonly dir: string
  private queue: Promise<unknown> = Promise.resolve()

  constructor(identityRoot: string) {
    this.dir = `${identityRoot}/groups`
  }

  async load(): Promise<StoredGroup[]> {
    let names: string[]
    try {
      names = await fs.promises.readdir(this.dir)
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        console.warn('GroupStore: cannot list groups', err)
      }
      return []
    }
    const groups: StoredGroup[] = []
    for (const name of names) {
      const id = GROUP_FILE.exec(name)?.[1]
      if (!id) continue
      const group = await this.read(id)
      if (group) groups.push(group)
    }
    return groups
  }

  private async read(id: string): Promise<StoredGroup | null> {
    const path = this.pathFor(id)
    try {
      const parsed = JSON.parse(await fs.promises.readFile(path, 'utf8')) as unknown
      if (isStoredGroup(parsed, id)) return parsed
      console.warn('GroupStore: group file has an unexpected shape')
    } catch (err) {
      console.warn('GroupStore: cannot read group file', err)
    }
    await fs.promises.rename(path, `${path}.bad`).catch(() => {})
    return null
  }

  save(group: StoredGroup): Promise<void> {
    return this.write(this.pathFor(group.id), JSON.stringify(group))
  }

  remove(id: string): Promise<void> {
    return this.run(() => fs.promises.rm(this.pathFor(id), { force: true }))
  }

  async readProfileName(): Promise<string> {
    try {
      const raw = await fs.promises.readFile(`${this.dir}/profile.json`, 'utf8')
      const { name } = JSON.parse(raw) as { name?: unknown }
      return typeof name === 'string' ? name : ''
    } catch {
      return ''
    }
  }

  saveProfileName(name: string): Promise<void> {
    return this.write(`${this.dir}/profile.json`, JSON.stringify({ name }))
  }

  private pathFor(id: string): string {
    return `${this.dir}/${id}.json`
  }

  private write(path: string, data: string): Promise<void> {
    return this.run(async () => {
      await fs.promises.mkdir(this.dir, { recursive: true })
      await fs.promises.writeFile(`${path}.tmp`, data, 'utf8')
      await fs.promises.rename(`${path}.tmp`, path)
    })
  }

  private run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task)
    this.queue = next.catch(() => {})
    return next
  }
}
