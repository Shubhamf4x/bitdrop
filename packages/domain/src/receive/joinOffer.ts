import { create } from 'zustand'
import { canJoinFromDeepLink, joinSession } from '../transfer/commands'

interface JoinOfferState {
  code: string | null
}

export const joinOfferStore = create<JoinOfferState>()(() => ({ code: null }))
export const useJoinOffer = joinOfferStore

export function offerJoinCode(code: string): boolean {
  if (!canJoinFromDeepLink(code)) return false
  joinOfferStore.setState({ code })
  return true
}

export function dismissJoinOffer(): void {
  joinOfferStore.setState({ code: null })
}

export async function acceptJoinOffer(): Promise<void> {
  const { code } = joinOfferStore.getState()
  dismissJoinOffer()
  if (code === null || !canJoinFromDeepLink(code)) return
  await joinSession(code)
}
