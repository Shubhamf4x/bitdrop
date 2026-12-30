import { useCallback, useEffect } from 'react'
import { toSelectedFiles, useExternalFileHandoff } from '@bitdrop/domain'
import { bridgeApi, hasBridge } from '../api/bridgeApi'

export function useExternalFiles(onAccepted: () => void) {
  const handoff = useExternalFileHandoff(onAccepted)
  const { offer } = handoff

  const receive = useCallback((files: PickedFile[]) => offer(toSelectedFiles(files)), [offer])

  useEffect(() => {
    if (!hasBridge()) return

    const unsubscribe = bridgeApi.onExternalFiles(receive)

    bridgeApi
      .externalFilesReady()
      .then(receive)
      .catch((err) => console.error('externalFilesReady', err))

    return unsubscribe
  }, [receive])

  return handoff
}
