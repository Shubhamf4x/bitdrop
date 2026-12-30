import { useEffect } from 'react'
import { keepLoadingGroups } from './groupCommands'
import { useGroupStore } from './groupStore'

export function useGroupsReady(needed = true): boolean {
  const loaded = useGroupStore((s) => s.loaded)

  useEffect(() => {
    if (needed && !loaded) return keepLoadingGroups()
  }, [needed, loaded])

  return loaded
}
