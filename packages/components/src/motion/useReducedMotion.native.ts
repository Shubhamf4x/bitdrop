import { useEffect, useState, useSyncExternalStore } from 'react'
import { AccessibilityInfo } from 'react-native'
import { getReduceMotion, subscribeReduceMotion } from './motionPreference'

export function useReducedMotion(): boolean {
  const preferred = useSyncExternalStore(subscribeReduceMotion, getReduceMotion, getReduceMotion)
  const [system, setSystem] = useState(false)

  useEffect(() => {
    let active = true
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setSystem(value)
      })
      .catch(() => {})
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystem)
    return () => {
      active = false
      subscription.remove()
    }
  }, [])

  return preferred || system
}
