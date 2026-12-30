import Hyperswarm, { type NoiseKeyPair, type PeerInfo, type PeerSocket } from 'hyperswarm'
import { attachRelayDial } from '../relay/announce'
import { relayThrough } from '../relay/config'

export const MAX_GROUP_CONNECTIONS = 48

const noop = (): void => {}

export interface GroupSwarm {
  on(event: 'connection', listener: (socket: PeerSocket, info: PeerInfo) => void): unknown
  join(topic: Uint8Array, opts: { server: boolean; client: boolean }): unknown
  leave(topic: Uint8Array): unknown
  joinPeer(publicKey: Uint8Array): void
  leavePeer(publicKey: Uint8Array): void
  status(topic: Uint8Array): { refresh(): Promise<unknown> } | null
  destroy(): Promise<void>
}

export type CreateGroupSwarm = (keyPair: NoiseKeyPair) => GroupSwarm

export const createGroupSwarm: CreateGroupSwarm = (keyPair) => {
  const swarm = new Hyperswarm({ keyPair, relayThrough, maxPeers: MAX_GROUP_CONNECTIONS })
  attachRelayDial(swarm.dht, { onAllRelaysBusy: noop, onPeerDial: noop, onRelayDial: noop })
  return swarm
}
