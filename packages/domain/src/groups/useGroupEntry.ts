import { useEffect, useState } from 'react'
import { isGroupLink, MAX_GROUPS } from '@bitdrop/core'
import { groupLimit, usePlusStore } from '../plus/plusStore'
import { createGroup, joinGroup } from './groupCommands'
import { useGroupStore } from './groupStore'

export type GroupEntryMode = 'create' | 'join'
export type GroupEntryError = 'link' | 'limit' | 'plus' | 'failed'

export interface GroupEntryOptions {
  mode: GroupEntryMode | null
  initialLink?: string
  onDone: (groupId: string) => void
}

export function useGroupEntry({ mode, initialLink = '', onDone }: GroupEntryOptions) {
  const profileName = useGroupStore((s) => s.profileName)
  const groups = useGroupStore((s) => s.groups)
  const limit = usePlusStore(groupLimit)
  const full = groups.length >= limit
  const limitError: GroupEntryError = limit < MAX_GROUPS ? 'plus' : 'limit'
  const [groupName, setGroupName] = useState('')
  const [memberName, setMemberName] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<GroupEntryError | null>(null)

  useEffect(() => {
    if (!mode) return
    setGroupName('')
    setMemberName(profileName)
    setLink(initialLink)
    setError(null)
  }, [mode, initialLink])

  const main = mode === 'create' ? groupName : link
  const canSubmit = !busy && main.trim().length > 0 && memberName.trim().length > 0

  const change = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setError(null)
  }

  const submit = async (): Promise<void> => {
    if (!mode || !canSubmit) return
    if (mode === 'join' && !isGroupLink(link)) return setError('link')
    const known = mode === 'join' && groups.some((group) => group.link === link.trim())
    if (full && !known && (mode === 'create' || limitError === 'plus')) return setError(limitError)
    setBusy(true)
    const group =
      mode === 'create'
        ? await createGroup(groupName.trim(), memberName.trim())
        : await joinGroup(link, memberName.trim())
    setBusy(false)
    if (group) onDone(group.id)
    else setError(full ? limitError : 'failed')
  }

  return {
    groupName,
    setGroupName: change(setGroupName),
    memberName,
    setMemberName: change(setMemberName),
    link,
    setLink: change(setLink),
    busy,
    error,
    canSubmit,
    submit
  }
}
