import { beforeEach, describe, expect, it, vi } from 'vitest'
import b4a from 'b4a'
import crypto from 'hypercore-crypto'
import type { PeerControlMessage } from '../transfer/control-channel'
import type { PeerSession, TransferSwarmCallbacks } from '../transfer/swarm'
import type { DeviceIdentity } from '../identity/device-identity-store'
import type { RememberedPeer } from './remembered-peer'
import { PairingCoordinator, type PairingCoordinatorDeps } from './pairing-coordinator'

interface FakeSwarm {
  callbacks: TransferSwarmCallbacks
  sessions: Map<string, PeerSession>
}

const { swarms } = vi.hoisted(() => ({ swarms: [] as FakeSwarm[] }))

vi.mock('../transfer/swarm', () => ({
  TransferSwarm: vi.fn(function (callbacks: TransferSwarmCallbacks) {
    const sessions = new Map<string, PeerSession>()
    swarms.push({ callbacks, sessions })
    return {
      generateKey: () => b4a.toString(crypto.randomBytes(32), 'hex'),
      join: async () => {},
      sendTo: (key: string, message: PeerControlMessage) =>
        sessions.get(key)?.controlChannel.send(message),
      getHandshakeHash: (key: string) => sessions.get(key)?.handshakeHash ?? null,
      endSession: async () => sessions.clear(),
      destroy: async () => {}
    }
  })
}))

function createDevice(name: string) {
  const keys = crypto.keyPair()
  const identity: DeviceIdentity = {
    ...keys,
    displayName: name,
    deviceType: 'phone',
    createdAt: 0
  }
  const saved: RememberedPeer[] = []
  const pairing = new PairingCoordinator({
    identityStore: {},
    deviceIdentityStore: { getOrCreate: async () => identity },
    rememberedStore: {
      get: async () => null,
      remember: async (peer: RememberedPeer) => {
        saved.push(peer)
        return peer
      }
    },
    emit: () => {},
    onRememberConfirmed: () => {}
  } as unknown as PairingCoordinatorDeps)
  return { pairing, saved, swarm: swarms[swarms.length - 1] }
}

type Device = ReturnType<typeof createDevice>

function connect(a: Device, b: Device) {
  const handshakeHash = crypto.randomBytes(64)
  const destroy = vi.fn()
  const sent: PeerControlMessage[] = []
  const sessionTo = (target: Device, peerKey: string, ownKey: string): PeerSession =>
    ({
      peerKey,
      handshakeHash,
      socket: { destroy },
      drive: null,
      controlChannel: {
        send: (message: PeerControlMessage) => {
          sent.push(message)
          queueMicrotask(() => {
            const session = target.swarm.sessions.get(ownKey)
            if (session) target.swarm.callbacks.onControlMessage(message, session)
          })
        }
      }
    }) as unknown as PeerSession
  const toB = sessionTo(b, 'b', 'a')
  const toA = sessionTo(a, 'a', 'b')
  a.swarm.sessions.set('b', toB)
  b.swarm.sessions.set('a', toA)
  a.swarm.callbacks.onPeerConnected(toB)
  b.swarm.callbacks.onPeerConnected(toA)
  return { destroy, sent }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

describe('PairingCoordinator', () => {
  beforeEach(() => {
    swarms.length = 0
  })

  it('pairs two devices that share the code', async () => {
    const host = createDevice('Host')
    const joiner = createDevice('Joiner')
    const { topic } = await host.pairing.host()
    await joiner.pairing.join(topic)
    connect(host, joiner)
    await settle()

    expect(host.saved.map((peer) => peer.displayName)).toEqual(['Joiner'])
    expect(joiner.saved.map((peer) => peer.displayName)).toEqual(['Host'])
  })

  it('neither pairs with nor reveals the code to a device without it', async () => {
    const host = createDevice('Host')
    const stranger = createDevice('Stranger')
    const { topic } = await host.pairing.host()
    await stranger.pairing.join('0'.repeat(64))
    const { destroy, sent } = connect(host, stranger)
    await settle()

    expect(host.saved).toEqual([])
    expect(destroy).toHaveBeenCalled()
    expect(JSON.stringify(sent)).not.toContain(topic)
    expect(sent.some((message) => message.type === 'pairing-info')).toBe(false)
  })

  it('ignores a stranger that skips the proof', async () => {
    const host = createDevice('Host')
    const { topic } = await host.pairing.host()
    const sent: PeerControlMessage[] = []
    const session = {
      peerKey: 'x',
      handshakeHash: crypto.randomBytes(64),
      socket: { destroy: vi.fn() },
      controlChannel: { send: (message: PeerControlMessage) => sent.push(message) }
    } as unknown as PeerSession
    host.swarm.sessions.set('x', session)
    host.swarm.callbacks.onPeerConnected(session)
    host.swarm.callbacks.onControlMessage(
      { type: 'remember-vote', transferId: topic, vote: 'remember', isMine: false },
      session
    )
    await settle()

    expect(sent.map((message) => message.type)).toEqual(['challenge'])
    expect(host.saved).toEqual([])
  })
  it('uses a pairing code only once', async () => {
    const host = createDevice('Host')
    const friend = createDevice('Friend')
    const stranger = createDevice('Stranger')
    const { topic } = await host.pairing.host()
    await friend.pairing.join(topic)
    connect(host, friend)
    await settle()
    await stranger.pairing.join(topic)
    const { destroy } = connect(host, stranger)
    await settle()

    expect(host.saved.map((peer) => peer.displayName)).toEqual(['Friend'])
    expect(destroy).toHaveBeenCalled()
    expect((await host.pairing.host()).topic).not.toBe(topic)
  })

  it('stops accepting the code when pairing is closed', async () => {
    const host = createDevice('Host')
    const late = createDevice('Late')
    const { topic } = await host.pairing.host()
    host.pairing.stop()
    await late.pairing.join(topic)
    connect(host, late)
    await settle()

    expect(host.saved).toEqual([])
    expect(late.saved).toEqual([])
  })
})
