import type { DeviceType } from '../identity/device-type'

export const MAX_GROUP_NAME_LEN = 60
export const MAX_MEMBER_NAME_LEN = 40
export const MAX_FILES_PER_POST = 100
export const MAX_GROUPS = 20

export type GroupStatus = 'active' | 'removed' | 'expired'

export type GroupFileState = 'none' | 'waiting' | 'downloading' | 'checking' | 'saved' | 'failed'

export type GroupFileFailure = 'save' | 'mismatch' | 'transfer'

export interface GroupMemberView {
  key: string
  name: string
  deviceType: DeviceType
  online: boolean
  isOwner: boolean
  isMe: boolean
  isBlocked: boolean
}

export interface GroupFileView {
  id: string
  name: string
  size: number
  at: number
  authorKey: string
  authorName: string
  isMine: boolean
  sources: number
  state: GroupFileState
  received: number
  sharing: boolean
  openPath: string | null
  failure: GroupFileFailure | null
}

export interface GroupView {
  id: string
  name: string
  link: string
  status: GroupStatus
  isOwner: boolean
  onlineCount: number
  unread: number
  createdAt: number
  members: GroupMemberView[]
  files: GroupFileView[]
}

export interface GroupsListReply {
  groups: GroupView[]
  profileName: string
}

export interface GroupCreateInput {
  name: string
  memberName: string
}

export interface GroupJoinInput {
  link: string
  memberName: string
}

export interface GroupShareFile {
  path: string
  name?: string
  isTemporary?: boolean
}

export interface GroupShareInput {
  groupId: string
  files: GroupShareFile[]
}

export interface GroupShareReply {
  added: number
  failed: string[]
}

export interface GroupFileInput {
  groupId: string
  fileId: string
}

export interface GroupDownloadInput extends GroupFileInput {
  targetDir: string
}

export interface GroupFileMovedInput extends GroupFileInput {
  path: string | null
  openPath: string
}

export interface GroupMemberInput {
  groupId: string
  memberKey: string
}

export interface GroupBlockInput extends GroupMemberInput {
  blocked: boolean
}

export interface GroupRPC {
  groupsList(): Promise<GroupsListReply>
  groupCreate(input: GroupCreateInput): Promise<GroupView>
  groupJoin(input: GroupJoinInput): Promise<GroupView>
  groupLeave(groupId: string): Promise<void>
  groupRename(input: { groupId: string; name: string }): Promise<void>
  groupShare(input: GroupShareInput): Promise<GroupShareReply>
  groupDeleteFile(input: GroupFileInput): Promise<void>
  groupDownload(input: GroupDownloadInput): Promise<void>
  groupCancelDownload(input: GroupFileInput): Promise<void>
  groupFileMoved(input: GroupFileMovedInput): Promise<void>
  groupRemoveMember(input: GroupMemberInput): Promise<void>
  groupBlockMember(input: GroupBlockInput): Promise<void>
  groupResetLink(groupId: string): Promise<GroupView>
  groupSeen(groupId: string): Promise<void>
}

export type GroupEvent =
  | { type: 'group-changed'; group: GroupView }
  | { type: 'group-left'; groupId: string }
  | {
      type: 'group-progress'
      groupId: string
      fileId: string
      state: 'downloading' | 'checking'
      received: number
    }
  | { type: 'group-share-progress'; groupId: string; done: number; total: number }
  | {
      type: 'group-file-saved'
      groupId: string
      fileId: string
      name: string
      path: string
    }
