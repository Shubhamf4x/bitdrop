import { MAX_GROUPS } from '@bitdrop/core'
import type { GroupFileFailure, GroupFileView, GroupView } from '@bitdrop/core'
import { FREE_GROUPS } from '../plus/plusStore'
import { formatFileSize } from '../format'
import type { Translate } from '../i18n'
import { toProgressPercent } from '../transfer/rate'
import type { TransferActivity } from '../transfer/activity'
import { isGroupDownloadActive, type GroupProgress, type GroupsState } from './groupStore'
import type { GroupEntryError } from './useGroupEntry'

export type GroupFileAction = 'download' | 'cancel' | 'open' | 'retry'

export interface GroupFileRow {
  subtitle: string
  tone: 'muted' | 'success' | 'danger' | 'info'
  progressPercent?: number
  action: GroupFileAction | null
  canRemove: boolean
  canReport: boolean
}

const FAILURE_KEYS: Record<GroupFileFailure, string> = {
  save: 'groups:file.failedSave',
  mismatch: 'groups:file.failedMismatch',
  transfer: 'groups:file.failedTransfer'
}

export function getGroupEntryError(t: Translate, error: GroupEntryError): string {
  if (error === 'link') return t('groups:linkInvalid')
  if (error === 'limit') return t('groups:limit', { count: MAX_GROUPS })
  if (error === 'plus') return t('groups:plusLimit', { count: FREE_GROUPS, max: MAX_GROUPS })
  return t('groups:actionFailed')
}

export function getGroupInviteText(t: Translate, group: GroupView): string {
  return `${t('groups:shareText', { name: getGroupName(t, group) })}\n${group.link}`
}

export function getGroupName(t: Translate, group: GroupView): string {
  return group.name || t('groups:unnamed')
}

export function getGroupSummary(t: Translate, group: GroupView): string {
  if (group.status === 'removed') return t('groups:ended.removedTitle')
  if (group.status === 'expired') return t('groups:ended.expiredTitle')
  if (!group.name) return t('groups:connecting')
  const online = group.members.filter((member) => member.online).length
  return [
    t('groups:members', { count: group.members.length }),
    t('groups:online', { count: online })
  ].join(' · ')
}

function describe(
  t: Translate,
  file: GroupFileView
): Omit<GroupFileRow, 'subtitle' | 'canRemove' | 'canReport'> & { status: string } {
  switch (file.state) {
    case 'waiting':
      return {
        status: t(file.sources > 0 ? 'groups:file.waiting' : 'groups:file.waitingForSource'),
        tone: 'muted',
        action: 'cancel'
      }
    case 'downloading':
    case 'checking':
      return {
        status:
          file.state === 'checking'
            ? t('groups:file.checking')
            : `${toProgressPercent(file.received, file.size)}%`,
        tone: 'info',
        action: 'cancel',
        progressPercent:
          file.state === 'checking' ? 100 : toProgressPercent(file.received, file.size)
      }
    case 'failed':
      return {
        status: t(FAILURE_KEYS[file.failure ?? 'transfer']),
        tone: 'danger',
        action: 'retry'
      }
    case 'saved':
      return file.isMine
        ? { status: t('groups:file.sharedByYou'), tone: 'success', action: null }
        : { status: t('groups:file.saved'), tone: 'success', action: 'open' }
    case 'none':
      if (file.sources > 0) {
        return {
          status: t('groups:file.available', { count: file.sources }),
          tone: 'muted',
          action: 'download'
        }
      }
      return file.isMine
        ? { status: t('groups:file.notHere'), tone: 'muted', action: null }
        : { status: t('groups:file.noneOnline'), tone: 'muted', action: 'download' }
  }
}

export function getGroupFileRow(
  t: Translate,
  group: Pick<GroupView, 'status' | 'isOwner'>,
  stored: GroupFileView,
  progress?: GroupProgress
): GroupFileRow {
  const running = stored.state === 'downloading' || stored.state === 'checking'
  const file = running && progress ? { ...stored, ...progress } : stored
  const { status, ...row } = describe(t, file)
  const author = file.isMine ? t('groups:you') : file.authorName || t('groups:someone')
  return {
    ...row,
    subtitle: [author, formatFileSize(file.size), status].join(' · '),
    canRemove: group.status === 'active' && (group.isOwner || file.isMine),
    canReport: !file.isMine
  }
}

export function getDownloadableFiles(group: GroupView): GroupFileView[] {
  return group.files.filter(
    (file) => !file.isMine && (file.state === 'none' || file.state === 'failed')
  )
}

export function getSharePercent(progress: { done: number; total: number }): number {
  return toProgressPercent(progress.done, progress.total)
}

export function getGroupActivity(state: GroupsState): TransferActivity {
  let bytesTransferred = 0
  let totalBytes = 0
  let active = false
  let deviceCount = 0
  const batch = new Set(state.batch)
  for (const group of state.groups) {
    for (const file of group.files) {
      if (file.state === 'saved' && batch.has(file.id)) {
        totalBytes += file.size
        bytesTransferred += file.size
        continue
      }
      if (!isGroupDownloadActive(file)) continue
      active = true
      deviceCount = Math.max(deviceCount, group.onlineCount)
      totalBytes += file.size
      const progress = state.progress[file.id]
      if (file.state === 'checking' || progress?.state === 'checking') bytesTransferred += file.size
      else bytesTransferred += progress?.received ?? file.received
    }
  }
  return {
    active,
    settled: true,
    role: active ? 'receiver' : null,
    phase: 'transferring',
    deviceCount,
    receivedPeers: [],
    percent: toProgressPercent(bytesTransferred, totalBytes),
    bytesTransferred,
    totalBytes
  }
}
