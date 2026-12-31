import b4a from 'b4a'
import fs from 'bare-fs'
import crypto from 'hypercore-crypto'
import type { PeerInfo, PeerSocket } from 'hyperswarm'
import { firstFreePath, partialPath, receiveFile, type Bitmap } from '@bitdrop/drive'
import type { DeviceType } from '../identity/device-type'
import { whenRelayConfReady } from '../relay/conf'
import { BadRequestError } from '../rpc/protocol'
import { PEER_DISCONNECTED_REASON } from '../transfer/drive'
import { fileExists, hasRoomFor } from '../transfer/fs-utils'
import { markReceived } from '../transfer/web-mark'
import { cleanFileName } from '../transfer/file-names'
import { LookupRetry } from '../transfer/lookup-retry'
import { getFileName, isValidHexKey, joinFilePath } from '../transfer/utils'
import { hashFile } from './file-hash'
import { deleteQuietly, describeFile, errorCode, isUnchanged, moveFile } from './group-files'
import { GroupSession, type GroupMessage } from './group-session'
import { GroupState, MAX_GROUP_FILES, MAX_GROUP_MEMBERS } from './group-state'
import type { GroupStore, LocalFile, StoredGroup } from './group-store'
import { MAX_GROUP_CONNECTIONS, type CreateGroupSwarm, type GroupSwarm } from './group-swarm'
import { encodeGroupLink } from './invite-link'
import {
  MAX_KEYS_PER_RECORD,
  membershipProof,
  secretHashFor,
  signRecord,
  topicFor,
  verifyRecord,
  type EpochContent,
  type KeyPair,
  type MemberContent,
  type RecordContent,
  type VerifiedRecord
} from './records'
import type {
  GroupEvent,
  GroupFileFailure,
  GroupFileView,
  GroupShareFile,
  GroupShareReply,
  GroupStatus,
  GroupView
} from './types'

const MAX_PREVIOUS_SECRETS = 5
const MAX_ACTIVE_DOWNLOADS = 3
const MAX_TRANSFER_ATTEMPTS = 5
const RETRY_SAME_PEER_MS = 10_000
const HELLO_TIMEOUT_MS = 15_000
const RECORDS_PER_MESSAGE = 100
const CHANGE_DELAY_MS = 120
const SAVE_DELAY_MS = 400
const FAREWELL_MS = 300
const INTRODUCTION_MS = 30_000
const SHARE_PROGRESS_MS = 200
const MAX_PENDING_INTRODUCTIONS = 1_000
const MAX_UNSEEN_PER_MEMBER = 200
const MANY_UNSEEN = 100

interface Download {
  fileId: string
  targetDir: string
  state: 'waiting' | 'downloading' | 'checking'
  received: number
  bitmap: Bitmap | undefined
  tempPath: string
  attempts: number
  fetchedFrom: string | null
  cancelled: boolean
  abort: AbortController
  peerKey: string | null
  readonly badPeers: Set<string>
  readonly retryAt: Map<string, number>
}

export interface GroupDeps {
  store: GroupStore
  createSwarm: CreateGroupSwarm
  emit: (event: GroupEvent) => void
  deviceType: DeviceType
  filesDir: string
}

const hex = (bytes: Uint8Array): string => b4a.toString(bytes, 'hex')
const unhex = (value: string): Uint8Array => b4a.from(value, 'hex')
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

let lastFinish: Promise<unknown> = Promise.resolve()

function finishing<T>(task: () => Promise<T>): Promise<T> {
  const next = lastFinish.then(task, task)
  lastFinish = next.catch(() => {})
  return next
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 20_000 && value.every(isValidHexKey)
}

export class Group {
  readonly id: string
  private readonly deps: GroupDeps
  private readonly state: GroupState
  private readonly keyPair: KeyPair
  private readonly myKey: string
  private readonly createdAt: number
  private status: GroupStatus
  private secret: Uint8Array
  private previousSecrets: Uint8Array[]
  private unread: Set<string>
  private readonly blocked: Set<string>
  private readonly local: Map<string, LocalFile>
  private readonly introducedBy: Map<string, string>
  private readonly held = new Set<string>()
  private readonly downloads = new Map<string, Download>()
  private readonly failures = new Map<string, GroupFileFailure>()
  private readonly sessions = new Map<PeerSocket, GroupSession>()
  private readonly introductions = new Map<string, ReturnType<typeof setTimeout>>()
  private swarm: GroupSwarm | null = null
  private lookupRetry: LookupRetry | null = null
  private changeTimer: ReturnType<typeof setTimeout> | null = null
  private saveTimer: ReturnType<typeof setTimeout> | null = null
  private closed = false

  constructor(stored: StoredGroup, deps: GroupDeps) {
    this.id = stored.id
    this.deps = deps
    this.createdAt = stored.createdAt
    this.status = stored.status
    this.keyPair = { publicKey: unhex(stored.publicKey), secretKey: unhex(stored.secretKey) }
    this.myKey = stored.publicKey
    this.secret = unhex(stored.secret)
    this.previousSecrets = stored.previousSecrets.map(unhex)
    this.unread = new Set(stored.unread)
    this.blocked = new Set(stored.blocked)
    this.local = new Map(Object.entries(stored.files))
    this.introducedBy = new Map(Object.entries(stored.introducedBy ?? {}))
    this.state = new GroupState(stored.id, stored.ownerKey, stored.publicKey)
    for (const record of stored.records) this.state.applyRaw(record)
  }

  get isOwner(): boolean {
    return this.myKey === this.state.ownerKey
  }

  get currentStatus(): GroupStatus {
    return this.status
  }

  get link(): string {
    return encodeGroupLink({ secret: this.secret, ownerKey: unhex(this.state.ownerKey) })
  }

  start(): void {
    if (this.swarm || this.closed || this.status !== 'active') return
    const swarm = this.deps.createSwarm(this.keyPair)
    this.swarm = swarm
    swarm.on('connection', (socket, info) => this.onConnection(socket, info))
    for (const secret of this.previousSecrets) {
      swarm.join(topicFor(secret), { server: true, client: false })
    }
    this.joinCurrentTopic()
    this.dialOwner()
    this.lookupRetry = new LookupRetry(
      async () => swarm.status(topicFor(this.secret))?.refresh(),
      () => this.authedSessions().length > 0
    )
    this.lookupRetry.start()
    void this.refreshFiles()
  }

  private joinCurrentTopic(): void {
    const swarm = this.swarm
    if (!swarm) return
    const topic = topicFor(this.secret)
    const join = () => {
      if (this.swarm === swarm) swarm.join(topic, { server: true, client: true })
    }
    whenRelayConfReady().then(join, join)
  }

  private dialOwner(): void {
    if (this.isOwner) return
    whenRelayConfReady().then(
      () => this.onIntroduced([this.state.ownerKey]),
      () => this.onIntroduced([this.state.ownerKey])
    )
  }

  async stop(): Promise<void> {
    this.lookupRetry?.stop()
    this.lookupRetry = null
    const swarm = this.swarm
    this.swarm = null
    for (const download of this.downloads.values()) download.abort.abort()
    for (const timer of this.introductions.values()) clearTimeout(timer)
    this.introductions.clear()
    for (const session of this.sessions.values()) session.close()
    this.sessions.clear()
    if (swarm) await swarm.destroy().catch((err) => console.warn('Group: swarm stop failed', err))
  }

  async destroy(): Promise<void> {
    this.closed = true
    const downloads = Array.from(this.downloads.values())
    for (const download of downloads) this.dropDownload(download)
    await this.stop()
    await Promise.all(downloads.map((download) => this.discardPartial(download)))
    if (this.changeTimer) clearTimeout(this.changeTimer)
    this.changeTimer = null
    await this.saveNow()
  }

  async leave(): Promise<void> {
    const mine = this.state.members.get(this.myKey)
    if (this.status === 'active' && mine) {
      const record = signRecord(
        this.id,
        { ...mine.content, left: true, at: this.stamp(mine.content.at) },
        this.keyPair
      )
      const sessions = this.authedSessions()
      for (const session of sessions) session.send({ t: 'records', records: [record.signed] })
      if (sessions.length > 0) await pause(FAREWELL_MS)
    }
    this.closed = true
    if (this.saveTimer) clearTimeout(this.saveTimer)
    if (this.changeTimer) clearTimeout(this.changeTimer)
    const downloads = Array.from(this.downloads.values())
    for (const download of downloads) this.dropDownload(download)
    await this.stop()
    await Promise.all(downloads.map((download) => this.discardPartial(download)))
    for (const file of this.local.values()) {
      if (file.owned && file.path) await deleteQuietly(file.path)
    }
  }

  private stamp(after = 0): number {
    return Math.max(Date.now(), after + 1)
  }

  introduce(memberName: string): void {
    const previous = this.state.members.get(this.myKey)
    this.publish({
      kind: 'member',
      signer: this.myKey,
      name: memberName,
      deviceType: this.deps.deviceType,
      left: false,
      at: this.stamp(previous?.content.at)
    })
  }

  rename(name: string): void {
    this.requireOwner()
    this.publish({
      kind: 'info',
      signer: this.myKey,
      name,
      at: this.stamp(this.state.renamedAt)
    })
  }

  private requireOwner(): void {
    if (!this.isOwner) throw new BadRequestError('Only the group owner can do this')
  }

  private requireActive(): void {
    if (this.status !== 'active') throw new BadRequestError('This group is no longer active')
  }

  private publish(content: RecordContent): VerifiedRecord {
    const record = signRecord(this.id, content, this.keyPair)
    if (this.state.apply(record) !== 'added') throw new BadRequestError('This group is full')
    for (const session of this.authedSessions()) {
      session.send({ t: 'records', records: [record.signed] })
    }
    this.changed()
    return record
  }

  async share(files: GroupShareFile[]): Promise<GroupShareReply> {
    this.requireActive()
    const failed: string[] = []
    let added = 0
    const planned = await Promise.all(
      files.map(async (file) => ({ file, before: await describeFile(file.path) }))
    )
    const total = planned.reduce((sum, { before }) => sum + (before?.size ?? 0), 0)
    let done = 0
    let reportedAt = 0
    const report = (bytes: number) => {
      const now = Date.now()
      if (now - reportedAt < SHARE_PROGRESS_MS && bytes < total) return
      reportedAt = now
      this.deps.emit({ type: 'group-share-progress', groupId: this.id, done: bytes, total })
    }

    for (const { file, before } of planned) {
      const name = cleanFileName(file.name || getFileName(file.path))
      try {
        if (!before) throw new Error('File is not readable')
        const { hash, size } = await hashFile(file.path, {
          onProgress: (bytes) => report(done + bytes)
        })
        const after = await describeFile(file.path)
        if (size !== before.size || after?.size !== size || after.mtimeMs !== before.mtimeMs) {
          throw new Error('File changed while it was being added')
        }
        if (this.closed || this.status !== 'active') throw new Error('Group closed')
        const path = file.isTemporary ? await this.adopt(file.path, name) : file.path
        const kept = await describeFile(path)
        if (!kept) throw new Error('File is not readable')
        const record = this.publish({
          kind: 'file',
          signer: this.myKey,
          name,
          size,
          hash,
          nonce: hex(crypto.randomBytes(32)),
          at: this.stamp()
        })
        this.keep(record.id, { path, openPath: path, ...kept, owned: file.isTemporary === true })
        added += 1
      } catch (err) {
        console.warn('Group: could not add a file', err)
        failed.push(name)
        if (file.isTemporary) await deleteQuietly(file.path)
      }
      done += before?.size ?? 0
    }
    await this.saveNow()
    return { added, failed }
  }

  private async adopt(path: string, name: string): Promise<string> {
    const dir = `${this.deps.filesDir}/${this.id}/${hex(crypto.randomBytes(8))}`
    await fs.promises.mkdir(dir, { recursive: true })
    const target = `${dir}/${name}`
    await moveFile(path, target)
    return target
  }

  private keep(fileId: string, file: LocalFile): void {
    this.local.set(fileId, file)
    this.setHeld(fileId, file.path !== null)
    this.changed()
  }

  private isHidden(fileId: string): boolean {
    const author = this.state.file(fileId)?.content.signer
    return author !== undefined && this.blocked.has(author)
  }

  private setHeld(fileId: string, usable: boolean): void {
    const held = usable && !this.isHidden(fileId)
    if (this.held.has(fileId) === held) return
    if (held) this.held.add(fileId)
    else this.held.delete(fileId)
    for (const session of this.authedSessions()) {
      session.send({ t: 'files', add: held ? [fileId] : [], drop: held ? [] : [fileId] })
    }
    this.changed()
  }

  async refreshFiles(): Promise<void> {
    for (const [fileId, file] of Array.from(this.local)) {
      const ok = await isUnchanged(file)
      if (this.closed) return
      if (this.local.get(fileId) === file) this.setHeld(fileId, ok)
    }
  }

  async deleteFile(fileId: string): Promise<void> {
    this.requireActive()
    const file = this.state.file(fileId)
    if (!file) return
    if (!this.isOwner && file.content.signer !== this.myKey) {
      throw new BadRequestError('Only the sender or the group owner can remove this file')
    }
    this.publish({ kind: 'delete', signer: this.myKey, fileId, at: this.stamp() })
    this.forgetFile(fileId)
    await this.saveNow()
  }

  private forgetFile(fileId: string): void {
    if (this.state.file(fileId)) return
    const download = this.downloads.get(fileId)
    if (download) this.dropDownload(download)
    const file = this.local.get(fileId)
    this.local.delete(fileId)
    this.failures.delete(fileId)
    this.unread.delete(fileId)
    this.setHeld(fileId, false)
    if (file?.owned && file.path) void deleteQuietly(file.path)
  }

  async fileMoved(fileId: string, path: string | null, openPath: string): Promise<void> {
    const file = this.local.get(fileId)
    const record = this.state.file(fileId)
    if (!file || !record) return
    const moved = path ? await describeFile(path) : null
    const usable = moved !== null && moved.size === record.content.size
    this.local.set(fileId, {
      path: usable ? path : null,
      openPath,
      size: record.content.size,
      mtimeMs: moved?.mtimeMs ?? 0,
      owned: false
    })
    this.setHeld(fileId, usable)
    this.changed()
    await this.saveNow()
  }

  seen(): void {
    if (this.unread.size === 0) return
    this.unread.clear()
    this.changed()
  }

  async removeMember(memberKey: string): Promise<void> {
    this.requireOwner()
    this.requireActive()
    if (memberKey === this.myKey || !this.state.members.has(memberKey)) {
      throw new BadRequestError('This person cannot be removed')
    }
    await this.rotate([memberKey])
  }

  async setBlocked(memberKey: string, blocked: boolean): Promise<void> {
    if (memberKey === this.myKey || !this.state.members.has(memberKey)) {
      throw new BadRequestError('This person cannot be blocked')
    }
    if (blocked) this.blocked.add(memberKey)
    else this.blocked.delete(memberKey)
    if (blocked) {
      for (const { id } of this.state.files()) {
        if (!this.isHidden(id)) continue
        const download = this.downloads.get(id)
        if (download) this.dropDownload(download)
        this.failures.delete(id)
        this.unread.delete(id)
        this.setHeld(id, false)
      }
      this.pump()
    } else {
      await this.refreshFiles()
    }
    this.changed()
    await this.saveNow()
  }

  async resetLink(): Promise<void> {
    this.requireOwner()
    this.requireActive()
    await this.rotate([])
  }

  private async rotate(removing: string[]): Promise<void> {
    const current = this.state.epoch?.content
    const removed = Array.from(new Set([...(current?.removed ?? []), ...removing])).slice(
      -MAX_KEYS_PER_RECORD
    )
    this.dropUnseen(removing)
    const members = Array.from(this.state.members.values())
      .filter(({ content }) => !content.left && !removed.includes(content.signer))
      .map(({ content }) => content.signer)
    const secret = b4a.from(crypto.randomBytes(32))
    const record = signRecord<EpochContent>(
      this.id,
      {
        kind: 'epoch',
        signer: this.myKey,
        epoch: (current?.epoch ?? 0) + 1,
        secretHash: secretHashFor(secret),
        members,
        removed,
        at: this.stamp()
      },
      this.keyPair
    )
    if (!verifyRecord(this.id, record.signed)) {
      throw new BadRequestError('This group could not be changed')
    }
    this.changeSecret(secret)
    this.state.apply(record)
    this.dropOutsiders()
    await this.saveNow()
    this.greetAgain()
    this.changed()
  }

  private dropUnseen(removing: string[]): void {
    const suspicious = this.introducedBy.size > MANY_UNSEEN
    for (const [key, source] of Array.from(this.introducedBy)) {
      if (!suspicious && !removing.includes(source)) continue
      this.introducedBy.delete(key)
      for (const fileId of this.state.dropMember(key)) this.forgetFile(fileId)
    }
  }

  private dropOutsiders(): void {
    for (const fileId of this.state.dropOutsiders()) this.forgetFile(fileId)
    for (const key of Array.from(this.introducedBy.keys())) {
      if (!this.state.knows(key)) this.introducedBy.delete(key)
    }
  }

  async rejoin(secret: Uint8Array): Promise<void> {
    const neverConnected = this.state.name === ''
    if (this.status === 'active' && !neverConnected) return
    if (!b4a.equals(secret, this.secret)) this.changeSecret(secret)
    this.status = 'active'
    const mine = this.state.members.get(this.myKey)
    if (mine) this.introduce(mine.content.name)
    await this.saveNow()
    this.greetAgain()
    this.start()
    this.changed()
  }

  private changeSecret(secret: Uint8Array): void {
    const retired = [this.secret, ...this.previousSecrets]
    this.secret = secret
    this.previousSecrets = retired
      .filter((old) => !b4a.equals(old, secret))
      .slice(0, MAX_PREVIOUS_SECRETS)
    for (const old of retired.slice(MAX_PREVIOUS_SECRETS)) this.swarm?.leave(topicFor(old))
    this.joinCurrentTopic()
  }

  private greetAgain(): void {
    for (const session of Array.from(this.sessions.values())) {
      this.greet(session)
      this.evaluate(session)
    }
  }

  private authedSessions(): GroupSession[] {
    return Array.from(this.sessions.values()).filter((session) => session.authed)
  }

  private onConnection(socket: PeerSocket, info: PeerInfo): void {
    const peerKey = hex(info.publicKey)
    const drop = () => {
      const session = this.sessions.get(socket)
      if (!session) return
      this.sessions.delete(socket)
      session.close()
      this.changed()
      this.pump()
    }
    socket.on('error', drop)
    socket.on('close', drop)

    const session = GroupSession.open(socket, peerKey, (message, from) =>
      this.onMessage(message, from)
    )
    if (!session || this.closed || !this.swarm) {
      socket.destroy()
      return
    }
    this.sessions.set(socket, session)
    this.greet(session)
    const timer = setTimeout(() => {
      if (!session.authed) session.close()
    }, HELLO_TIMEOUT_MS)
    socket.on('close', () => clearTimeout(timer))
  }

  private greet(session: GroupSession): void {
    session.send({
      t: 'hello',
      proofs: [this.secret, ...this.previousSecrets].map((secret) =>
        membershipProof(secret, session.handshakeHash, this.keyPair.publicKey)
      )
    })
  }

  private evaluate(session: GroupSession): void {
    const { proofs } = session
    if (!proofs || proofs.length === 0) return
    const expected = (secret: Uint8Array) =>
      membershipProof(secret, session.handshakeHash, unhex(session.peerKey))
    const [latest] = proofs

    if (this.state.isRemoved(session.peerKey)) {
      session.authed = false
      const known = [this.secret, ...this.previousSecrets].some((s) => expected(s) === latest)
      if (known) this.sendRekey(session)
      this.closeSoon(session)
      return
    }
    if (latest === expected(this.secret)) {
      if (session.authed) return
      session.authed = true
      this.introducedBy.delete(session.peerKey)
      this.sendSync(session)
      this.introduceOthers(session)
      this.changed()
      return
    }
    session.authed = false
    if (this.previousSecrets.some((secret) => expected(secret) === latest)) {
      this.sendRekey(session)
      return
    }
    if (proofs.includes(expected(this.secret))) return
    session.close()
  }

  private introduceOthers(session: GroupSession): void {
    const others = this.authedSessions().filter(({ peerKey }) => peerKey !== session.peerKey)
    if (others.length === 0) return
    session.send({ t: 'online', keys: others.map(({ peerKey }) => peerKey) })
    for (const other of others) other.send({ t: 'online', keys: [session.peerKey] })
  }

  private onIntroduced(keys: string[]): void {
    if (!this.swarm) return
    for (const key of keys) {
      if (this.introductions.size >= MAX_PENDING_INTRODUCTIONS) break
      if (key === this.myKey || this.introductions.has(key) || this.state.isRemoved(key)) continue
      this.introductions.set(
        key,
        setTimeout(() => {
          this.introductions.delete(key)
          this.swarm?.leavePeer(unhex(key))
        }, INTRODUCTION_MS)
      )
    }
    this.dialIntroduced()
  }

  private dialIntroduced(): void {
    const connected = new Set(Array.from(this.sessions.values(), ({ peerKey }) => peerKey))
    for (const key of this.introductions.keys()) {
      if (connected.size >= MAX_GROUP_CONNECTIONS) return
      const known = key === this.state.ownerKey || this.state.members.has(key)
      if (connected.has(key) || !known) continue
      connected.add(key)
      this.swarm?.joinPeer(unhex(key))
    }
  }

  private closeSoon(session: GroupSession): void {
    setTimeout(() => session.close(), FAREWELL_MS)
  }

  private sendRekey(session: GroupSession): void {
    const record = this.state.epoch
    if (!record || session.rekeyedTo === record.content.epoch) return
    if (record.content.secretHash !== secretHashFor(this.secret)) return
    session.rekeyedTo = record.content.epoch
    const allowed = record.content.members.includes(session.peerKey)
    session.send({
      t: 'rekey',
      record: record.signed,
      ...(allowed ? { secret: hex(this.secret) } : {})
    })
    if (!allowed) this.closeSoon(session)
  }

  private sendSync(session: GroupSession): void {
    session.send({
      t: 'sync',
      have: this.state.records().map((record) => record.id),
      files: Array.from(this.held)
    })
  }

  private onMessage(message: GroupMessage, session: GroupSession): void {
    if (this.closed) return
    if (message.t === 'hello') {
      if (!isIdList(message.proofs) || message.proofs.length > MAX_PREVIOUS_SECRETS + 1) return
      session.proofs = message.proofs
      this.evaluate(session)
      return
    }
    if (message.t === 'rekey') {
      this.onRekey(message.record, message.secret, session)
      return
    }
    if (!session.authed) return

    switch (message.t) {
      case 'online': {
        if (!isIdList(message.keys) || message.keys.length > MAX_GROUP_CONNECTIONS) return
        this.onIntroduced(message.keys)
        return
      }
      case 'sync': {
        if (!isIdList(message.have) || !isIdList(message.files)) return
        const have = new Set(message.have)
        const missing = this.state.records().filter((record) => !have.has(record.id))
        for (let i = 0; i < missing.length; i += RECORDS_PER_MESSAGE) {
          session.send({
            t: 'records',
            records: missing.slice(i, i + RECORDS_PER_MESSAGE).map((record) => record.signed)
          })
        }
        session.files.clear()
        for (const id of message.files) session.files.add(id)
        this.changed()
        this.pump()
        return
      }
      case 'records': {
        if (!Array.isArray(message.records) || message.records.length > RECORDS_PER_MESSAGE) return
        this.onRecords(message.records, session)
        return
      }
      case 'files': {
        if (!isIdList(message.add) || !isIdList(message.drop)) return
        for (const id of message.add) {
          if (session.files.size >= MAX_GROUP_FILES) break
          session.files.add(id)
        }
        for (const id of message.drop) session.files.delete(id)
        this.changed()
        this.pump()
        return
      }
      case 'want': {
        if (isValidHexKey(message.id)) void this.serve(message.id, session)
        return
      }
    }
  }

  private onRekey(value: unknown, secretHex: string | undefined, session: GroupSession): void {
    const record = verifyRecord(this.id, value)
    if (record?.content.kind !== 'epoch' || record.content.signer !== this.state.ownerKey) return
    const { epoch, removed, members, secretHash } = record.content
    if (epoch <= (this.state.epoch?.content.epoch ?? 0)) return

    if (removed.includes(this.myKey)) {
      this.end('removed')
      return
    }
    const mine = secretHashFor(this.secret) === secretHash
    if (!mine) {
      if (isValidHexKey(secretHex) && secretHashFor(unhex(secretHex)) === secretHash) {
        this.changeSecret(unhex(secretHex))
      } else {
        if (!members.includes(this.myKey)) this.end('expired')
        return
      }
    }
    this.state.apply(record)
    this.dropOutsiders()
    void this.saveNow()
    this.greetAgain()
    if (!session.authed) this.evaluate(session)
    this.changed()
  }

  private end(status: GroupStatus): void {
    this.status = status
    for (const download of Array.from(this.downloads.values())) this.dropDownload(download)
    this.changed()
    void this.saveNow()
    void this.stop()
  }

  private admits(record: VerifiedRecord, session: GroupSession): boolean {
    const { content } = record
    if (content.kind === 'file' || content.kind === 'delete')
      return this.state.knows(content.signer)
    if (content.kind !== 'member' || this.state.knows(content.signer)) return true

    const met = this.authedSessions().some(({ peerKey }) => peerKey === content.signer)
    if (met) {
      if (this.state.members.size >= MAX_GROUP_MEMBERS) this.makeRoom()
      return true
    }
    if (!this.state.belongs(record as VerifiedRecord<MemberContent>)) return false
    let introduced = 0
    for (const source of this.introducedBy.values()) if (source === session.peerKey) introduced += 1
    return introduced < MAX_UNSEEN_PER_MEMBER
  }

  private makeRoom(): void {
    const unseen = Array.from(this.introducedBy.keys()).pop()
    if (!unseen) return
    this.introducedBy.delete(unseen)
    for (const fileId of this.state.dropMember(unseen)) this.forgetFile(fileId)
  }

  private onRecords(values: unknown[], session: GroupSession): void {
    const added: VerifiedRecord[] = []
    for (const value of values) {
      const record = verifyRecord(this.id, value)
      if (!record) continue
      const { content } = record
      if (content.kind === 'epoch' && content.secretHash !== secretHashFor(this.secret)) continue
      if (!this.admits(record, session)) continue
      const isNew = content.kind === 'member' && !this.state.knows(content.signer)
      if (this.state.apply(record) !== 'added') continue
      added.push(record)
      if (isNew && !this.authedSessions().some(({ peerKey }) => peerKey === content.signer)) {
        this.introducedBy.set(content.signer, session.peerKey)
      }
      if (
        content.kind === 'file' &&
        content.signer !== this.myKey &&
        !this.blocked.has(content.signer)
      ) {
        this.unread.add(record.id)
      }
      if (content.kind === 'delete') this.forgetFile(content.fileId)
      if (content.kind === 'epoch') {
        this.dropOutsiders()
        for (const other of Array.from(this.sessions.values())) this.evaluate(other)
      }
    }
    if (added.length === 0) return
    this.dialIntroduced()
    for (const other of this.authedSessions()) {
      if (other !== session) {
        other.send({ t: 'records', records: added.map((record) => record.signed) })
      }
    }
    this.changed()
  }

  private async serve(fileId: string, session: GroupSession): Promise<void> {
    const file = this.local.get(fileId)
    const record = this.state.file(fileId)
    const usable =
      file !== undefined && record !== null && !this.isHidden(fileId) && (await isUnchanged(file))
    if (!usable) this.setHeld(fileId, false)
    try {
      await session.drive.serve(fileId, record?.content.name ?? 'file', usable ? file.path : null)
    } catch (err) {
      console.warn('Group: sending stopped', err instanceof Error ? err.message : String(err))
    }
  }

  download(fileId: string, targetDir: string): void {
    this.requireActive()
    const record = this.state.file(fileId)
    if (!record || this.isHidden(fileId)) {
      throw new BadRequestError('This file is no longer in the group')
    }
    if (this.downloads.has(fileId) || this.held.has(fileId)) return
    this.failures.delete(fileId)
    this.downloads.set(fileId, {
      fileId,
      targetDir,
      state: 'waiting',
      received: 0,
      bitmap: undefined,
      tempPath: joinFilePath(targetDir, `${record.content.name}.${fileId.slice(0, 8)}.bitdrop`),
      attempts: 0,
      fetchedFrom: null,
      cancelled: false,
      abort: new AbortController(),
      peerKey: null,
      badPeers: new Set(),
      retryAt: new Map()
    })
    this.changed()
    this.pump()
  }

  cancelDownload(fileId: string): void {
    this.failures.delete(fileId)
    const download = this.downloads.get(fileId)
    if (download) this.dropDownload(download)
    this.changed()
    this.pump()
  }

  private dropDownload(download: Download): void {
    download.cancelled = true
    if (this.downloads.get(download.fileId) === download) this.downloads.delete(download.fileId)
    const idle = download.state === 'waiting'
    download.abort.abort()
    if (idle) void this.discardPartial(download)
  }

  private async discardPartial(download: Download): Promise<void> {
    await deleteQuietly(partialPath(download.tempPath))
    await deleteQuietly(download.tempPath)
  }

  private pickSource(download: Download): GroupSession | null {
    const now = Date.now()
    const load = (peerKey: string) =>
      Array.from(this.downloads.values()).filter(
        (other) => other.state === 'downloading' && other.peerKey === peerKey
      ).length
    const options = this.authedSessions().filter(
      (session) =>
        session.files.has(download.fileId) &&
        !download.badPeers.has(session.peerKey) &&
        (download.retryAt.get(session.peerKey) ?? 0) <= now
    )
    options.sort((a, b) => load(a.peerKey) - load(b.peerKey))
    return options[0] ?? null
  }

  private pump(): void {
    if (!this.swarm || this.closed) return
    let active = 0
    for (const download of this.downloads.values()) if (download.state !== 'waiting') active += 1
    for (const download of Array.from(this.downloads.values())) {
      if (active >= MAX_ACTIVE_DOWNLOADS) return
      if (download.state !== 'waiting') continue
      const source = this.pickSource(download)
      if (!source) continue
      active += 1
      void this.run(download, source)
    }
  }

  private async run(download: Download, session: GroupSession): Promise<void> {
    download.state = 'downloading'
    download.peerKey = session.peerKey
    download.abort = new AbortController()
    this.changed()
    try {
      await this.fetchFrom(download, session)
    } catch (err) {
      await this.onDownloadError(download, session, err)
    }
    this.changed()
    this.pump()
  }

  private async fetchFrom(download: Download, session: GroupSession): Promise<void> {
    const { fileId } = download
    const { signal } = download.abort
    const record = this.state.file(fileId)
    if (!record) return this.dropDownload(download)
    const { name, size, hash } = record.content

    if (!(await session.drive.supported.catch(() => false))) {
      throw new Error(PEER_DISCONNECTED_REASON)
    }
    if (download.bitmap && !(await fileExists(partialPath(download.tempPath)))) {
      download.bitmap = undefined
      download.received = 0
    }
    const alreadyFetched =
      download.fetchedFrom !== null && (await describeFile(download.tempPath))?.size === size
    if (!alreadyFetched) {
      if (!download.bitmap && !(await hasRoomFor(download.tempPath, size))) {
        throw Object.assign(new Error('Not enough free space'), { code: 'ENOSPC' })
      }
      await this.receiveFrom(download, session, size)
    }

    download.state = 'checking'
    this.changed()
    const check = await hashFile(download.tempPath, {
      signal,
      onProgress: (received) => this.reportDownload(download, received)
    })
    if (check.hash !== hash || check.size !== size) {
      download.badPeers.add(download.fetchedFrom ?? session.peerKey)
      download.fetchedFrom = null
      await deleteQuietly(download.tempPath)
      throw new MismatchError()
    }

    const finalPath = await finishing(async () => {
      const path = await firstFreePath(
        joinFilePath(download.targetDir, name),
        async (candidate) => !(await fileExists(candidate))
      )
      if (download.cancelled) throw new Error('Cancelled')
      await moveFile(download.tempPath, path)
      await markReceived(path)
      return path
    })
    const saved = await describeFile(finalPath)
    if (!saved) throw Object.assign(new Error('Saved file is not readable'), { code: 'ENOENT' })
    if (this.downloads.get(fileId) === download) this.downloads.delete(fileId)
    if (!this.state.file(fileId)) return
    this.failures.delete(fileId)
    this.keep(fileId, { path: finalPath, openPath: finalPath, ...saved, owned: false })
    await this.saveNow()
    this.deps.emit({
      type: 'group-file-saved',
      groupId: this.id,
      fileId,
      name: getFileName(finalPath),
      path: finalPath
    })
  }

  private async receiveFrom(
    download: Download,
    session: GroupSession,
    size: number
  ): Promise<void> {
    const { fileId } = download
    const channel = session.drive.session(fileId)
    try {
      const pending = receiveFile(download.tempPath, channel, {
        transferId: fileId,
        expectedSize: size,
        signal: download.abort.signal,
        overwrite: true,
        resumeBits: download.bitmap?.serialize(),
        onProgress: (received) => this.reportDownload(download, received),
        onChunkWritten: (bitmap) => {
          download.bitmap = bitmap
        }
      })
      session.send({ t: 'want', id: fileId })
      await pending
      download.fetchedFrom = session.peerKey
      download.bitmap = undefined
    } finally {
      channel.close()
    }
  }

  private reportDownload(download: Download, received: number): void {
    if (download.cancelled || download.state === 'waiting') return
    download.received = received
    this.deps.emit({
      type: 'group-progress',
      groupId: this.id,
      fileId: download.fileId,
      state: download.state,
      received
    })
  }

  private async onDownloadError(
    download: Download,
    session: GroupSession,
    err: unknown
  ): Promise<void> {
    if (download.cancelled) {
      await this.discardPartial(download)
      return
    }
    download.state = 'waiting'
    download.peerKey = null
    if (!this.swarm || session.closed || download.abort.signal.aborted) return
    const message = err instanceof Error ? err.message : String(err)
    if (message === PEER_DISCONNECTED_REASON) {
      this.retryLater(download, session)
      return
    }

    if (err instanceof MismatchError) {
      download.received = 0
      if (!this.pickSource(download)) await this.failDownload(download, 'mismatch')
      return
    }
    if (errorCode(err) !== null) {
      console.warn('Group: could not save a file', err)
      await this.failDownload(download, 'save')
      return
    }
    if (err instanceof Error && err.name === 'IntegrityError') {
      download.badPeers.add(session.peerKey)
      download.bitmap = undefined
      download.received = 0
      if (!this.pickSource(download)) await this.failDownload(download, 'mismatch')
      return
    }

    download.attempts += 1
    if (download.attempts >= MAX_TRANSFER_ATTEMPTS) {
      await this.failDownload(download, 'transfer')
      return
    }
    this.retryLater(download, session)
  }

  private retryLater(download: Download, session: GroupSession): void {
    download.retryAt.set(session.peerKey, Date.now() + RETRY_SAME_PEER_MS)
    setTimeout(() => this.pump(), RETRY_SAME_PEER_MS + 50)
  }

  private async failDownload(download: Download, failure: GroupFileFailure): Promise<void> {
    if (this.downloads.get(download.fileId) === download) {
      this.downloads.delete(download.fileId)
      this.failures.set(download.fileId, failure)
    }
    download.cancelled = true
    await this.discardPartial(download)
  }

  private changed(): void {
    if (this.closed) return
    if (!this.changeTimer) {
      this.changeTimer = setTimeout(() => {
        this.changeTimer = null
        if (!this.closed) this.deps.emit({ type: 'group-changed', group: this.view() })
      }, CHANGE_DELAY_MS)
    }
    if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => void this.saveNow(), SAVE_DELAY_MS)
    }
  }

  async saveNow(): Promise<void> {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = null
    try {
      await this.deps.store.save(this.serialize())
    } catch (err) {
      console.error('Group: could not save the group', err)
    }
  }

  serialize(): StoredGroup {
    return {
      version: 1,
      id: this.id,
      ownerKey: this.state.ownerKey,
      createdAt: this.createdAt,
      status: this.status,
      secret: hex(this.secret),
      previousSecrets: this.previousSecrets.map(hex),
      publicKey: this.myKey,
      secretKey: hex(this.keyPair.secretKey),
      unread: Array.from(this.unread),
      blocked: Array.from(this.blocked),
      introducedBy: Object.fromEntries(this.introducedBy),
      records: this.state.serialize(),
      files: Object.fromEntries(this.local)
    }
  }

  view(): GroupView {
    const online = new Set(this.authedSessions().map((session) => session.peerKey))
    const names = this.memberNames()
    const members = Array.from(this.state.members.values())
      .filter(({ content }) => !content.left && !this.state.isRemoved(content.signer))
      .map(({ content }) => {
        const isMe = content.signer === this.myKey
        return {
          key: content.signer,
          name: names.get(content.signer) ?? content.name,
          deviceType: content.deviceType,
          online: isMe ? this.status === 'active' : online.has(content.signer),
          isOwner: content.signer === this.state.ownerKey,
          isMe,
          isBlocked: this.blocked.has(content.signer)
        }
      })
      .sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name))
    const files = this.state
      .files()
      .filter(({ content }) => !this.blocked.has(content.signer))
      .map((record) => this.fileView(record.id, names))
      .filter((file): file is GroupFileView => file !== null)
      .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))

    return {
      id: this.id,
      name: this.state.name,
      link: this.link,
      status: this.status,
      isOwner: this.isOwner,
      onlineCount: online.size,
      unread: this.unread.size,
      createdAt: this.createdAt,
      members,
      files
    }
  }

  private memberNames(): Map<string, string> {
    const plain = (name: string) => name.normalize('NFKC').toLowerCase()
    const uses = new Map<string, number>()
    for (const { content } of this.state.members.values()) {
      uses.set(plain(content.name), (uses.get(plain(content.name)) ?? 0) + 1)
    }
    return new Map(
      Array.from(this.state.members.values(), ({ content }) => {
        const { signer, name } = content
        const isKnown = signer === this.state.ownerKey || signer === this.myKey
        const isShared = !isKnown && (uses.get(plain(name)) ?? 0) > 1
        return [signer, isShared ? `${name} #${signer.slice(0, 4)}` : name]
      })
    )
  }

  private fileView(fileId: string, names: Map<string, string>): GroupFileView | null {
    const record = this.state.file(fileId)
    if (!record) return null
    const { content } = record
    const download = this.downloads.get(fileId)
    const local = this.local.get(fileId)
    const isSaved = local !== undefined && (this.held.has(fileId) || local.path === null)
    const failure = this.failures.get(fileId) ?? null
    const settled = isSaved ? 'saved' : failure ? 'failed' : 'none'

    return {
      id: fileId,
      name: content.name,
      size: content.size,
      at: content.at,
      authorKey: content.signer,
      authorName: names.get(content.signer) ?? '',
      isMine: content.signer === this.myKey,
      sources: this.authedSessions().filter((session) => session.files.has(fileId)).length,
      state: download?.state ?? settled,
      received: download?.received ?? 0,
      sharing: this.held.has(fileId),
      openPath: isSaved ? local.openPath : null,
      failure
    }
  }
}

class MismatchError extends Error {
  constructor() {
    super('Downloaded file does not match')
    this.name = 'MismatchError'
  }
}
