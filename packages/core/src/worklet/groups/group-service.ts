import b4a from 'b4a'
import crypto from 'hypercore-crypto'
import type { DeviceType } from '../identity/device-type'
import { BadRequestError } from '../rpc/protocol'
import { isPathSafe, isValidHexKey } from '../transfer/utils'
import { Group, type GroupDeps } from './group'
import { deleteQuietly } from './group-files'
import { GroupStore, type StoredGroup } from './group-store'
import { createGroupSwarm, type CreateGroupSwarm } from './group-swarm'
import { decodeGroupLink } from './invite-link'
import { cleanLabel } from './names'
import { groupIdFor, type KeyPair } from './records'
import {
  MAX_FILES_PER_POST,
  MAX_GROUPS,
  MAX_GROUP_NAME_LEN,
  MAX_MEMBER_NAME_LEN,
  type GroupBlockInput,
  type GroupCreateInput,
  type GroupDownloadInput,
  type GroupEvent,
  type GroupFileInput,
  type GroupFileMovedInput,
  type GroupJoinInput,
  type GroupMemberInput,
  type GroupRPC,
  type GroupShareInput,
  type GroupShareReply,
  type GroupView,
  type GroupsListReply
} from './types'

const SUSPEND_TIMEOUT_MS = 5_000

export interface GroupServiceOptions {
  identityRoot: string
  filesDir?: string
  displayName?: string
  deviceType?: DeviceType
  emit: (event: GroupEvent) => void
  createSwarm?: CreateGroupSwarm
}

const hex = (bytes: Uint8Array): string => b4a.toString(bytes, 'hex')

export class GroupService implements GroupRPC {
  private readonly store: GroupStore
  private readonly deps: GroupDeps
  private readonly displayName: string
  private readonly groups = new Map<string, Group>()
  private readonly loaded: Promise<void>
  private lifecycle: Promise<unknown> = Promise.resolve()
  private suspended = false
  private profileName = ''

  constructor(options: GroupServiceOptions) {
    this.store = new GroupStore(options.identityRoot)
    this.displayName = cleanLabel(options.displayName, MAX_MEMBER_NAME_LEN) || 'Bitdrop Device'
    this.deps = {
      store: this.store,
      createSwarm: options.createSwarm ?? createGroupSwarm,
      emit: options.emit,
      deviceType: options.deviceType ?? 'unknown',
      filesDir: options.filesDir ?? `${options.identityRoot}/group-files`
    }
    this.loaded = this.load().catch((err) => console.error('GroupService: load failed', err))
  }

  private async load(): Promise<void> {
    this.profileName = cleanLabel(await this.store.readProfileName(), MAX_MEMBER_NAME_LEN)
    for (const stored of await this.store.load()) {
      const group = new Group(stored, this.deps)
      this.groups.set(group.id, group)
      if (!this.suspended) group.start()
    }
  }

  private async group(groupId: unknown): Promise<Group> {
    await this.loaded
    const group = typeof groupId === 'string' ? this.groups.get(groupId) : undefined
    if (!group) throw new BadRequestError('This group is not on this device')
    return group
  }

  private async rememberName(value: unknown): Promise<string> {
    const name = cleanLabel(value, MAX_MEMBER_NAME_LEN) || this.profileName || this.displayName
    if (name !== this.profileName) {
      this.profileName = name
      await this.store.saveProfileName(name)
    }
    return name
  }

  private requireRoom(): void {
    if (this.groups.size >= MAX_GROUPS) {
      throw new BadRequestError(`You can be in up to ${MAX_GROUPS} groups`)
    }
  }

  private async open(
    ownerKey: Uint8Array,
    secret: Uint8Array,
    keyPair: KeyPair,
    memberName: string,
    groupName?: string
  ): Promise<GroupView> {
    const stored: StoredGroup = {
      version: 1,
      id: groupIdFor(ownerKey),
      ownerKey: hex(ownerKey),
      createdAt: Date.now(),
      status: 'active',
      secret: hex(secret),
      previousSecrets: [],
      publicKey: hex(keyPair.publicKey),
      secretKey: hex(keyPair.secretKey),
      unread: [],
      records: [],
      files: {}
    }
    const group = new Group(stored, this.deps)
    if (groupName) group.rename(groupName)
    group.introduce(memberName)
    await this.store.save(group.serialize())
    this.groups.set(group.id, group)
    if (!this.suspended) group.start()
    return group.view()
  }

  async groupsList(): Promise<GroupsListReply> {
    await this.loaded
    const groups = Array.from(this.groups.values())
    await Promise.all(groups.map((group) => group.refreshFiles()))
    return {
      groups: groups.map((group) => group.view()),
      profileName: this.profileName || this.displayName
    }
  }

  async groupCreate(input: GroupCreateInput): Promise<GroupView> {
    await this.loaded
    const name = cleanLabel(input?.name, MAX_GROUP_NAME_LEN)
    if (!name) throw new BadRequestError('A group needs a name')
    this.requireRoom()
    const memberName = await this.rememberName(input.memberName)
    const keyPair = crypto.keyPair()
    return this.open(keyPair.publicKey, crypto.randomBytes(32), keyPair, memberName, name)
  }

  async groupJoin(input: GroupJoinInput): Promise<GroupView> {
    await this.loaded
    const invite = decodeGroupLink(input?.link)
    if (!invite) throw new BadRequestError('This is not a group invite link')
    const memberName = await this.rememberName(input.memberName)

    const existing = this.groups.get(groupIdFor(invite.ownerKey))
    if (existing && existing.currentStatus !== 'removed') {
      await existing.rejoin(invite.secret)
      return existing.view()
    }
    if (existing) await this.groupLeave(existing.id)
    this.requireRoom()
    return this.open(invite.ownerKey, invite.secret, crypto.keyPair(), memberName)
  }

  async groupLeave(groupId: string): Promise<void> {
    const group = await this.group(groupId)
    this.groups.delete(group.id)
    await group.leave()
    await this.store.remove(group.id)
    this.deps.emit({ type: 'group-left', groupId: group.id })
  }

  async groupRename(input: { groupId: string; name: string }): Promise<void> {
    const group = await this.group(input?.groupId)
    const name = cleanLabel(input.name, MAX_GROUP_NAME_LEN)
    if (!name) throw new BadRequestError('A group needs a name')
    group.rename(name)
  }

  async groupShare(input: GroupShareInput): Promise<GroupShareReply> {
    const group = await this.group(input?.groupId)
    const { files } = input
    if (!Array.isArray(files) || files.length === 0) throw new BadRequestError('No files to share')
    if (files.length > MAX_FILES_PER_POST || !files.every((file) => isPathSafe(file?.path))) {
      for (const file of files) {
        if (file?.isTemporary && isPathSafe(file.path)) await deleteQuietly(file.path)
      }
      throw new BadRequestError(`Share up to ${MAX_FILES_PER_POST} files at a time`)
    }
    return group.share(files)
  }

  async groupDeleteFile(input: GroupFileInput): Promise<void> {
    await (await this.group(input?.groupId)).deleteFile(input.fileId)
  }

  async groupDownload(input: GroupDownloadInput): Promise<void> {
    const group = await this.group(input?.groupId)
    if (!isPathSafe(input.targetDir)) throw new BadRequestError('Missing download folder')
    group.download(input.fileId, input.targetDir)
  }

  async groupCancelDownload(input: GroupFileInput): Promise<void> {
    ;(await this.group(input?.groupId)).cancelDownload(input.fileId)
  }

  async groupFileMoved(input: GroupFileMovedInput): Promise<void> {
    const group = await this.group(input?.groupId)
    const path = isPathSafe(input.path) ? input.path : null
    if (typeof input.openPath !== 'string') throw new BadRequestError('Missing openPath')
    await group.fileMoved(input.fileId, path, input.openPath)
  }

  async groupRemoveMember(input: GroupMemberInput): Promise<void> {
    const group = await this.group(input?.groupId)
    if (!isValidHexKey(input.memberKey)) throw new BadRequestError('Missing memberKey')
    await group.removeMember(input.memberKey)
  }

  async groupBlockMember(input: GroupBlockInput): Promise<void> {
    const group = await this.group(input?.groupId)
    if (!isValidHexKey(input.memberKey)) throw new BadRequestError('Missing memberKey')
    await group.setBlocked(input.memberKey, input.blocked === true)
  }

  async groupResetLink(groupId: string): Promise<GroupView> {
    const group = await this.group(groupId)
    await group.resetLink()
    return group.view()
  }

  async groupSeen(groupId: string): Promise<void> {
    ;(await this.group(groupId)).seen()
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const next = this.lifecycle.then(task, task)
    this.lifecycle = next.catch(() => {})
    return next
  }

  suspend(): Promise<void> {
    this.suspended = true
    return this.enqueue(async () => {
      if (!this.suspended) return
      await Promise.race([
        Promise.all(
          Array.from(this.groups.values()).map(async (group) => {
            await group.saveNow()
            await group.stop()
          })
        ),
        new Promise((resolve) => setTimeout(resolve, SUSPEND_TIMEOUT_MS))
      ])
    })
  }

  resume(): Promise<void> {
    this.suspended = false
    return this.enqueue(async () => {
      if (this.suspended) return
      for (const group of this.groups.values()) group.start()
    })
  }

  async destroy(): Promise<void> {
    this.suspended = true
    await this.loaded
    await Promise.all(Array.from(this.groups.values()).map((group) => group.destroy()))
  }
}
