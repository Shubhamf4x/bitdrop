import { isRelayKey } from './config'
import { watchDialOpen, type DialSocket } from '../transfer/connect-progress'
import { reportRelayBusy, watchRelayStatus } from './status'

interface DialTarget {
  connect(publicKey: Uint8Array, opts?: unknown): unknown
}

export interface RelayDialHooks {
  onAllRelaysBusy(): void
  onPeerDial(socket: DialSocket): void
  onRelayDial(): void
}

const attached = new WeakSet<DialTarget>()

export function attachRelayDial(dht: DialTarget, hooks: RelayDialHooks): void {
  if (attached.has(dht)) return
  attached.add(dht)

  const connect = dht.connect.bind(dht)
  dht.connect = (publicKey: Uint8Array, opts?: unknown) => {
    const socket = connect(publicKey, opts) as DialSocket
    if (!isRelayKey(publicKey)) {
      hooks.onPeerDial(socket)
      return socket
    }

    watchRelayStatus(socket, publicKey, hooks.onAllRelaysBusy)
    watchDialOpen(socket, () => reportRelayBusy(publicKey, hooks.onAllRelaysBusy))
    hooks.onRelayDial()
    return socket
  }
}
