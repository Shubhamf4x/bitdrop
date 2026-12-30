import { useEffect, useState } from 'react'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { clearGroupLink, groupStore, openGroup } from '@bitdrop/domain'
import { useTranslation } from '@bitdrop/locales'
import { GroupEntryForm } from '@/src/groups/GroupEntryForm'
import { lightTap } from '@/src/haptics'

export default function GroupEntryScreen() {
  const { t } = useTranslation(['groups'])
  const router = useRouter()
  const params = useLocalSearchParams<{ mode?: string }>()
  const mode = params.mode === 'join' ? 'join' : 'create'
  const [link] = useState(() => groupStore.getState().pendingLink ?? '')

  useEffect(() => clearGroupLink(), [])

  return (
    <>
      <Stack.Screen options={{ title: t(mode === 'join' ? 'groups:join' : 'groups:create') }} />
      <GroupEntryForm
        mode={mode}
        initialLink={link}
        onPlus={() => router.push('/plus')}
        onScan={() => router.push('/receive/scan')}
        onDone={(groupId) => {
          lightTap()
          openGroup(groupId)
          router.replace('/groups/detail')
        }}
      />
    </>
  )
}
