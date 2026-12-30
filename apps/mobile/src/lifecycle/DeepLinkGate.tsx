import { useEffect, useState } from 'react'
import { router, useNavigationContainerRef } from 'expo-router'
import { useGroupsReady, useGroupStore } from '@bitdrop/domain'
import { markRouterReady } from './deepLinkHandler'

export function DeepLinkGate() {
  const navigationRef = useNavigationContainerRef()
  const [ready, setReady] = useState(false)
  const linkPending = useGroupStore((s) => s.pendingLink !== null)
  const groupLinkOffered = useGroupsReady(linkPending) && linkPending

  useEffect(() => {
    const markWhenReady = () => {
      if (!navigationRef.isReady()) return
      markRouterReady()
      setReady(true)
    }

    const unsubscribe = navigationRef.addListener('state', markWhenReady)
    markWhenReady()

    return unsubscribe
  }, [navigationRef])

  useEffect(() => {
    if (!ready || !groupLinkOffered) return
    if (router.canDismiss()) router.dismissAll()
    router.navigate('/groups')
    router.push({ pathname: '/groups/entry', params: { mode: 'join' } })
  }, [ready, groupLinkOffered])

  return null
}
