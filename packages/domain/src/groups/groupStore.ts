import { create } from 'zustand'
import type { GroupEvent, GroupFileView, GroupView } from '@bitdrop/core'

export interface GroupProgress {
  state: 'downloading' | 'checking'
  received: number
}

export interface GroupShareProgress {
  done: number
  total: number
}

export interface GroupsState {
  loaded: boolean
  groups: GroupView[]
  profileName: string
  progress: Record<string, GroupProgress>
  sharing: Record<string, GroupShareProgress>
  openGroupId: string | null
  pendingLink: string | null
}

const initialState: GroupsState = {
  loaded: false,
  groups: [],
  profileName: '',
  progress: {},
  sharing: {},
  openGroupId: null,
  pendingLink: null
}

export const groupStore = create<GroupsState>()(() => initialState)
export const useGroupStore = groupStore

export type SavedGroupFile = Extract<GroupEvent, { type: 'group-file-saved' }>

const savedListeners = new Set<(file: SavedGroupFile) => void>()

export function onGroupFileSaved(listener: (file: SavedGroupFile) => void): () => void {
  savedListeners.add(listener)
  return () => {
    savedListeners.delete(listener)
  }
}

export function resetGroups(): void {
  groupStore.setState(initialState, true)
}

function byCreation(a: GroupView, b: GroupView): number {
  return b.createdAt - a.createdAt || a.id.localeCompare(b.id)
}

function isSameFile(a: GroupFileView, b: GroupFileView): boolean {
  return (Object.keys(b) as (keyof GroupFileView)[]).every((key) => a[key] === b[key])
}

function keepUnchangedFiles(previous: GroupView | undefined, next: GroupView): GroupView {
  if (!previous) return next
  const known = new Map(previous.files.map((file) => [file.id, file]))
  return {
    ...next,
    files: next.files.map((file) => {
      const before = known.get(file.id)
      return before && isSameFile(before, file) ? before : file
    })
  }
}

export function putGroup(incoming: GroupView): void {
  groupStore.setState((state) => {
    const group = keepUnchangedFiles(
      state.groups.find(({ id }) => id === incoming.id),
      incoming
    )
    const running = new Set(
      group.files
        .filter((file) => file.state === 'downloading' || file.state === 'checking')
        .map((file) => file.id)
    )
    const settled = group.files.filter((file) => !running.has(file.id) && file.id in state.progress)
    const progress = settled.length > 0 ? { ...state.progress } : state.progress
    for (const file of settled) delete progress[file.id]
    return {
      groups: [...state.groups.filter(({ id }) => id !== group.id), group].sort(byCreation),
      progress
    }
  })
}

export function setGroups(groups: GroupView[], profileName: string): void {
  groupStore.setState({ loaded: true, groups: [...groups].sort(byCreation), profileName })
}

export function setSharing(groupId: string, progress: GroupShareProgress | null): void {
  groupStore.setState((state) => {
    const sharing = { ...state.sharing }
    if (progress) sharing[groupId] = progress
    else delete sharing[groupId]
    return { sharing }
  })
}

export function applyGroupEvent(event: GroupEvent): void {
  switch (event.type) {
    case 'group-changed':
      if (groupStore.getState().loaded) putGroup(event.group)
      return
    case 'group-left':
      groupStore.setState((state) => ({
        groups: state.groups.filter(({ id }) => id !== event.groupId),
        openGroupId: state.openGroupId === event.groupId ? null : state.openGroupId
      }))
      return
    case 'group-progress':
      groupStore.setState((state) => ({
        progress: {
          ...state.progress,
          [event.fileId]: { state: event.state, received: event.received }
        }
      }))
      return
    case 'group-share-progress':
      if (event.groupId in groupStore.getState().sharing) {
        setSharing(event.groupId, { done: event.done, total: event.total })
      }
      return
    case 'group-file-saved':
      for (const listener of savedListeners) listener(event)
      return
  }
}

export function useGroup(groupId: string | null): GroupView | null {
  return useGroupStore((state) => state.groups.find(({ id }) => id === groupId) ?? null)
}

export function useUnreadGroups(): boolean {
  return useGroupStore((state) => state.groups.some(({ unread }) => unread > 0))
}

export function openGroup(groupId: string | null): void {
  groupStore.setState({ openGroupId: groupId })
}

export function offerGroupLink(link: string): void {
  groupStore.setState({ pendingLink: link, openGroupId: null })
}

export function clearGroupLink(): void {
  groupStore.setState({ pendingLink: null })
}
