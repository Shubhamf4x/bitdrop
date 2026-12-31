import { useEffect, useState } from 'react'
import { hostPairingSession, stopPairingSession } from '../transfer/commands'
import { usePairingVotes } from './usePairingVotes'

interface UsePairingHostResult {
  topic: string
  isPaired: boolean
  isWaiting: boolean
}

export function usePairingHost(isOpen: boolean): UsePairingHostResult {
  const [topic, setTopic] = useState('')
  const [isPaired, setIsPaired] = useState(false)
  const [isWaiting, setIsWaiting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let current = true
    setIsPaired(false)
    hostPairingSession()
      .then((hosted) => {
        if (current) setTopic(hosted)
      })
      .catch(() => {})
    return () => {
      current = false
      setTopic('')
      setIsWaiting(false)
      void stopPairingSession()
    }
  }, [isOpen])

  usePairingVotes({
    topic,
    engaged: isWaiting,
    onPeerConnected: () => setIsWaiting(true),
    onStalled: () => setIsWaiting(false),
    onPaired: () => {
      setIsPaired(true)
      setIsWaiting(false)
    }
  })

  return { topic, isPaired, isWaiting }
}
