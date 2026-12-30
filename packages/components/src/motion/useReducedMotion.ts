import { useSyncExternalStore } from 'react'
import { getReduceMotion, subscribeReduceMotion } from './motionPreference'

const QUERY = '(prefers-reduced-motion: reduce)'

const systemPrefersReduced = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.(QUERY).matches)

function subscribe(listener: () => void): () => void {
  const unsubscribe = subscribeReduceMotion(listener)
  const media = window.matchMedia?.(QUERY)
  media?.addEventListener('change', listener)
  return () => {
    unsubscribe()
    media?.removeEventListener('change', listener)
  }
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => getReduceMotion() || systemPrefersReduced(),
    getReduceMotion
  )
}
