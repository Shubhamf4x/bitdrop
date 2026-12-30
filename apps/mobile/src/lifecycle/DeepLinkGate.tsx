import { useEffect, useState } from 'react'
import { router, useNavigationContainerRef } from 'expo-router'
import { useGroupStore } from '@bitdrop/domain'
import { markRouterReady } from './deepLinkHandler'

export function DeepLinkGate() {
  const navigationRef = useNavigationContainerRef()
  const [ready, setReady] = useState(false)
  const groupLinkOffered = useGroupStore((s) => s.loaded && s.pendingLink !== null)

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
