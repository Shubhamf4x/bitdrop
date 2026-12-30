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

export const MAX_GROUP_RECORDS = 10_000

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
  private deleteCount = 0

  constructor(
    readonly groupId: string,
    readonly ownerKey: string
  ) {}

  get size(): number {
    return this.memberRecords.size + this.fileRecords.size + this.deleteCount + 2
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
    const record = this.fileRecords.get(fileId)
    return record && !this.isDeleted(record) ? record : null
  }

  files(): VerifiedRecord<FileContent>[] {
    return Array.from(this.fileRecords.values()).filter((record) => !this.isDeleted(record))
  }

  private isDeleted(record: VerifiedRecord<FileContent>): boolean {
    const deletes = this.deleteRecords.get(record.id)
    if (!deletes) return false
    return deletes.has(this.ownerKey) || deletes.has(record.content.signer)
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
    const full = this.size >= MAX_GROUP_RECORDS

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
        if (!current && full) return 'rejected'
        this.memberRecords.set(content.signer, record as VerifiedRecord<MemberContent>)
        return 'added'
      }
      case 'delete': {
        const deletes = this.deleteRecords.get(content.fileId)
        if (deletes?.has(content.signer)) return 'known'
        const author = this.fileRecords.get(content.fileId)?.content.signer
        if (full && content.signer !== this.ownerKey && content.signer !== author) return 'rejected'
        const next = deletes ?? new Map<string, VerifiedRecord<DeleteContent>>()
        next.set(content.signer, record as VerifiedRecord<DeleteContent>)
        this.deleteRecords.set(content.fileId, next)
        this.deleteCount += 1
        return 'added'
      }
      case 'file': {
        if (this.fileRecords.has(record.id)) return 'known'
        const file = record as VerifiedRecord<FileContent>
        if (this.isDeleted(file)) return 'known'
        if (full) return 'rejected'
        this.fileRecords.set(record.id, file)
        return 'added'
      }
    }
  }
}
