import { useEffect } from 'react'
import { useRouter } from 'expo-router'
import { useGroup, useGroupStore } from '@bitdrop/domain'
import { Layout } from '@/src/components'
import { GroupDetailView } from '@/src/groups/GroupDetailView'

export default function GroupDetailScreen() {
  const router = useRouter()
  const group = useGroup(useGroupStore((s) => s.openGroupId))
  const missing = group === null

  useEffect(() => {
    if (!missing) return
    if (router.canGoBack()) router.back()
    else router.replace('/groups')
  }, [missing, router])

  if (!group) return <Layout hasNativeHeader />
  return <GroupDetailView group={group} />
}
