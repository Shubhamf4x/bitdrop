import {
  verifyRecord,
  type DeleteContent,
  type EpochContent,
  type FileContent,
  type InfoContent,
  type MemberContent,
  type SignedRecord,
  type VerifiedRecord
} from './records'

export const MAX_GROUP_MEMBERS = 500
export const MAX_GROUP_FILES = 13_000

const SHARED_FILE_ROOM = 8_000
const MEMBER_FILE_ROOM = 12_000
const MAX_FILES_PER_MEMBER = 5_000
const ASSURED_FILES_PER_MEMBER = 100
const MAX_DELETES = 5_000

export type ApplyResult = 'added' | 'known' | 'rejected'

function isNewer(next: VerifiedRecord, current: VerifiedRecord | undefined): boolean {
  if (!current) return true
  if (next.content.at !== current.content.at) return next.content.at > current.content.at
  return next.id > current.id
}

export class GroupState {
  private info: VerifiedRecord<InfoContent> | null = null
  private epochRecord: VerifiedRecord<EpochContent> | null = null
  private readonly memberRecords = new Map<string, VerifiedRecord<MemberContent>>()
  private readonly fileRecords = new Map<string, VerifiedRecord<FileContent>>()
  private readonly deleteRecords = new Map<string, Map<string, VerifiedRecord<DeleteContent>>>()
  private readonly fileCounts = new Map<string, number>()
  private readonly deleteCounts = new Map<string, number>()
  private deleteCount = 0

  constructor(
    readonly groupId: string,
    readonly ownerKey: string,
    private readonly myKey = ownerKey
  ) {}

  get size(): number {
    return this.memberRecords.size + this.fileRecords.size + this.deleteCount + 2
  }

  get renamedAt(): number {
    return this.info?.content.at ?? 0
  }

  get name(): string {
    return this.info?.content.name ?? ''
  }

  get epoch(): VerifiedRecord<EpochContent> | null {
    return this.epochRecord
  }

  get members(): Map<string, VerifiedRecord<MemberContent>> {
    return this.memberRecords
  }

  isRemoved(memberKey: string): boolean {
    return this.epochRecord?.content.removed.includes(memberKey) ?? false
  }

  file(fileId: string): VerifiedRecord<FileContent> | null {
    return this.fileRecords.get(fileId) ?? null
  }

  files(): VerifiedRecord<FileContent>[] {
    return Array.from(this.fileRecords.values())
  }

  private isDeleted(record: VerifiedRecord<FileContent>): boolean {
    const deletes = this.deleteRecords.get(record.id)
    if (!deletes) return false
    return deletes.has(this.ownerKey) || deletes.has(record.content.signer)
  }

  knows(memberKey: string): boolean {
    return memberKey === this.ownerKey || this.memberRecords.has(memberKey)
  }

  belongs(record: VerifiedRecord<MemberContent>): boolean {
    const epoch = this.epochRecord?.content
    if (!epoch) return true
    const { signer, at, left } = record.content
    return left || at > epoch.at || epoch.members.includes(signer) || epoch.removed.includes(signer)
  }

  dropMember(memberKey: string): string[] {
    if (memberKey === this.ownerKey || memberKey === this.myKey) return []
    this.memberRecords.delete(memberKey)
    const files = this.files().filter(({ content }) => content.signer === memberKey)
    for (const file of files) this.dropFile(file)
    return files.map(({ id }) => id)
  }

  dropOutsiders(): string[] {
    const dropped: string[] = []
    for (const [key, record] of Array.from(this.memberRecords)) {
      if (key === this.ownerKey || key === this.myKey) continue
      const gone = record.content.left || this.isRemoved(key)
      if (this.belongs(record) && !(gone && !this.fileCounts.has(key))) continue
      dropped.push(...this.dropMember(key))
    }
    return dropped
  }

  private dropFile(record: VerifiedRecord<FileContent>): void {
    if (this.fileRecords.delete(record.id)) this.count(this.fileCounts, record.content.signer, -1)
  }

  private count(counts: Map<string, number>, key: string, change: number): void {
    const next = (counts.get(key) ?? 0) + change
    if (next > 0) counts.set(key, next)
    else counts.delete(key)
  }

  private hasRoomFor(signer: string): boolean {
    const total = this.fileRecords.size
    if (signer === this.ownerKey) return total < MAX_GROUP_FILES
    const own = this.fileCounts.get(signer) ?? 0
    if (own >= MAX_FILES_PER_MEMBER || total >= MEMBER_FILE_ROOM) return false
    return total < SHARED_FILE_ROOM || own < ASSURED_FILES_PER_MEMBER
  }

  private trimDeletes(): void {
    if (this.deleteCount <= MAX_DELETES) return
    let busiest = ''
    for (const [key, amount] of this.deleteCounts) {
      if (amount > (this.deleteCounts.get(busiest) ?? 0)) busiest = key
    }
    for (const [fileId, deletes] of this.deleteRecords) {
      if (!deletes.delete(busiest)) continue
      if (deletes.size === 0) this.deleteRecords.delete(fileId)
      this.deleteCount -= 1
      this.count(this.deleteCounts, busiest, -1)
      return
    }
  }

  records(): VerifiedRecord[] {
    const out: VerifiedRecord[] = []
    if (this.info) out.push(this.info)
    if (this.epochRecord) out.push(this.epochRecord)
    out.push(...this.memberRecords.values())
    for (const deletes of this.deleteRecords.values()) out.push(...deletes.values())
    out.push(...this.files())
    return out
  }

  serialize(): SignedRecord[] {
    return this.records().map((record) => record.signed)
  }

  applyRaw(value: unknown): { result: ApplyResult; record: VerifiedRecord | null } {
    const record = verifyRecord(this.groupId, value)
    if (!record) return { result: 'rejected', record: null }
    return { result: this.apply(record), record }
  }

  apply(record: VerifiedRecord): ApplyResult {
    const { content } = record

    switch (content.kind) {
      case 'info': {
        if (content.signer !== this.ownerKey) return 'rejected'
        if (!isNewer(record, this.info ?? undefined)) return 'known'
        this.info = record as VerifiedRecord<InfoContent>
        return 'added'
      }
      case 'epoch': {
        if (content.signer !== this.ownerKey) return 'rejected'
        if (content.epoch <= (this.epochRecord?.content.epoch ?? 0)) return 'known'
        this.epochRecord = record as VerifiedRecord<EpochContent>
        return 'added'
      }
      case 'member': {
        const current = this.memberRecords.get(content.signer)
        if (!isNewer(record, current)) return 'known'
        const reserved = content.signer === this.ownerKey || content.signer === this.myKey
        if (!current && !reserved && this.memberRecords.size >= MAX_GROUP_MEMBERS) return 'rejected'
        this.memberRecords.set(content.signer, record as VerifiedRecord<MemberContent>)
        return 'added'
      }
      case 'delete': {
        const deletes = this.deleteRecords.get(content.fileId)
        if (deletes?.has(content.signer)) return 'known'
        const file = this.fileRecords.get(content.fileId)
        if (file && content.signer !== this.ownerKey && content.signer !== file.content.signer) {
          return 'rejected'
        }
        const next = deletes ?? new Map<string, VerifiedRecord<DeleteContent>>()
        next.set(content.signer, record as VerifiedRecord<DeleteContent>)
        this.deleteRecords.set(content.fileId, next)
        this.deleteCount += 1
        this.count(this.deleteCounts, content.signer, 1)
        if (file) this.dropFile(file)
        this.trimDeletes()
        return 'added'
      }
      case 'file': {
        if (this.fileRecords.has(record.id)) return 'known'
        const file = record as VerifiedRecord<FileContent>
        if (this.isDeleted(file)) return 'known'
        if (!this.hasRoomFor(content.signer)) return 'rejected'
        this.fileRecords.set(record.id, file)
        this.count(this.fileCounts, content.signer, 1)
        return 'added'
      }
    }
  }
}
