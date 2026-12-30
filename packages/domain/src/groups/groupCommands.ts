import { MAX_FILES_PER_POST } from '@bitdrop/core'
import type { GroupShareFile, GroupShareReply, GroupView } from '@bitdrop/core'
import { getTransferApi, reportError } from '../transfer/binding'
import { groupStore, putGroup, setGroups, setSharing } from './groupStore'

const LOAD_RETRY_MS = 2_000

async function attempt<T>(context: string, task: () => Promise<T>): Promise<T | null> {
  try {
    return await task()
  } catch (error) {
    reportError(context, error)
    return null
  }
}

async function succeeds(context: string, task: () => Promise<void>): Promise<boolean> {
  return (await attempt(context, async () => (await task(), true))) === true
}

export async function loadGroups(): Promise<void> {
  await attempt('loadGroups', async () => {
    const { groups, profileName } = await getTransferApi().worker.groupsList()
    setGroups(groups, profileName)
  })
}

export function keepLoadingGroups(): () => void {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const load = async (): Promise<void> => {
    if (stopped || groupStore.getState().loaded) return
    await loadGroups()
    if (!stopped) timer = setTimeout(() => void load(), LOAD_RETRY_MS)
  }
  void load()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}

export async function createGroup(name: string, memberName: string): Promise<GroupView | null> {
  return attempt('createGroup', async () => {
    const group = await getTransferApi().worker.groupCreate({ name, memberName })
    putGroup(group)
    return group
  })
}

export async function joinGroup(link: string, memberName: string): Promise<GroupView | null> {
  return attempt('joinGroup', async () => {
    const group = await getTransferApi().worker.groupJoin({ link, memberName })
    putGroup(group)
    return group
  })
}

export function leaveGroup(groupId: string): Promise<boolean> {
  return succeeds('leaveGroup', () => getTransferApi().worker.groupLeave(groupId))
}

export function renameGroup(groupId: string, name: string): Promise<boolean> {
  return succeeds('renameGroup', () => getTransferApi().worker.groupRename({ groupId, name }))
}

export async function shareToGroup(
  groupId: string,
  files: GroupShareFile[]
): Promise<GroupShareReply> {
  if (files.length === 0) return { added: 0, failed: [] }
  setSharing(groupId, { done: 0, total: 0 })
  try {
    const outcome: GroupShareReply = { added: 0, failed: [] }
    for (let start = 0; start < files.length; start += MAX_FILES_PER_POST) {
      const batch = files.slice(start, start + MAX_FILES_PER_POST)
      const reply = await attempt('shareToGroup', () =>
        getTransferApi().worker.groupShare({
          groupId,
          files: batch.map(({ path, name, isTemporary }) => ({ path, name, isTemporary }))
        })
      )
      outcome.added += reply?.added ?? 0
      outcome.failed.push(...(reply?.failed ?? batch.map(({ path, name }) => name ?? path)))
    }
    return outcome
  } finally {
    setSharing(groupId, null)
  }
}

export function downloadGroupFile(
  groupId: string,
  fileId: string,
  targetDir: string
): Promise<boolean> {
  return succeeds('downloadGroupFile', () =>
    getTransferApi().worker.groupDownload({ groupId, fileId, targetDir })
  )
}

export function cancelGroupDownload(groupId: string, fileId: string): Promise<boolean> {
  return succeeds('cancelGroupDownload', () =>
    getTransferApi().worker.groupCancelDownload({ groupId, fileId })
  )
}

export function deleteGroupFile(groupId: string, fileId: string): Promise<boolean> {
  return succeeds('deleteGroupFile', () =>
    getTransferApi().worker.groupDeleteFile({ groupId, fileId })
  )
}

export function reportGroupFileMoved(
  groupId: string,
  fileId: string,
  path: string | null,
  openPath: string
): Promise<boolean> {
  return succeeds('reportGroupFileMoved', () =>
    getTransferApi().worker.groupFileMoved({ groupId, fileId, path, openPath })
  )
}

export function removeGroupMember(groupId: string, memberKey: string): Promise<boolean> {
  return succeeds('removeGroupMember', () =>
    getTransferApi().worker.groupRemoveMember({ groupId, memberKey })
  )
}

export function blockGroupMember(
  groupId: string,
  memberKey: string,
  blocked: boolean
): Promise<boolean> {
  return succeeds('blockGroupMember', () =>
    getTransferApi().worker.groupBlockMember({ groupId, memberKey, blocked })
  )
}

export function resetGroupLink(groupId: string): Promise<boolean> {
  return succeeds('resetGroupLink', async () => {
    putGroup(await getTransferApi().worker.groupResetLink(groupId))
  })
}

export function markGroupSeen(groupId: string): Promise<boolean> {
  return succeeds('markGroupSeen', () => getTransferApi().worker.groupSeen(groupId))
}
