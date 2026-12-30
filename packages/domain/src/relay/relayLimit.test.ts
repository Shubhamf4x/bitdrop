import { describe, expect, it } from 'vitest'
import type { IncomingFileOffer } from '@bitdrop/core'
import { NATIVE_RELAY_MAX_BYTES } from '../constants/transfer'
import { isReceiveRelayLimited, isRelayLimited } from './relayLimit'

const PEER = 'peer-a'
const OVER = NATIVE_RELAY_MAX_BYTES + 1

function offer(size: number): IncomingFileOffer {
  return { id: 'f1', transferId: 't1', name: 'big.mov', path: 'big.mov', size, kind: 'file' }
}

function receiveState(overrides: Partial<Parameters<typeof isReceiveRelayLimited>[0]> = {}) {
  return {
    transferPeerKey: PEER,
    incomingFileOffers: [offer(OVER)],
    connectionTypes: { [PEER]: 'relay' as const },
    ...overrides
  }
}

describe('isRelayLimited', () => {
  it('only limits relayed connections over 1 GB', () => {
    expect(isRelayLimited('relay', OVER)).toBe(true)
    expect(isRelayLimited('relay', NATIVE_RELAY_MAX_BYTES)).toBe(false)
    expect(isRelayLimited('direct', OVER)).toBe(false)
    expect(isRelayLimited('own-relay', OVER)).toBe(false)
    expect(isRelayLimited(null, OVER)).toBe(false)
  })
})

describe('isReceiveRelayLimited', () => {
  it('blocks a relayed transfer over 1 GB', () => {
    expect(isReceiveRelayLimited(receiveState())).toBe(true)
  })

  it('lets a direct connection through at any size', () => {
    expect(isReceiveRelayLimited(receiveState({ connectionTypes: { [PEER]: 'direct' } }))).toBe(
      false
    )
  })

  it('allows small relayed transfers', () => {
    expect(isReceiveRelayLimited(receiveState({ incomingFileOffers: [offer(1024)] }))).toBe(false)
  })

  it('does nothing before a sender is known', () => {
    expect(isReceiveRelayLimited(receiveState({ transferPeerKey: null }))).toBe(false)
  })
})
