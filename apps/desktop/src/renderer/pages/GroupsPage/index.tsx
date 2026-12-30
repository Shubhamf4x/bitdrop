import { useState } from 'react'
import {
  clearGroupLink,
  openGroup,
  useGroup,
  useGroupStore,
  type GroupEntryMode
} from '@bitdrop/domain'
import { GroupDetailView } from './GroupDetailView'
import { GroupEntryModal } from './GroupEntryModal'
import { GroupListView } from './GroupListView'

export default function GroupsPage() {
  const openGroupId = useGroupStore((s) => s.openGroupId)
  const pendingLink = useGroupStore((s) => s.pendingLink)
  const group = useGroup(openGroupId)
  const [entry, setEntry] = useState<GroupEntryMode | null>(null)

  const closeEntry = () => {
    setEntry(null)
    clearGroupLink()
  }

  return (
    <>
      {group ? (
        <GroupDetailView key={group.id} group={group} onBack={() => openGroup(null)} />
      ) : (
        <GroupListView onCreate={() => setEntry('create')} onJoin={() => setEntry('join')} />
      )}
      <GroupEntryModal
        mode={pendingLink ? 'join' : entry}
        initialLink={pendingLink ?? undefined}
        onClose={closeEntry}
        onDone={(groupId) => {
          closeEntry()
          openGroup(groupId)
        }}
      />
    </>
  )
}
