import Protomux, { type ProtomuxMessage } from 'protomux'
import c from 'compact-encoding'
import type { PeerSocket } from 'hyperswarm'
import { PeerDrive } from '../transfer/drive'
import type { SignedRecord } from './records'

const GROUP_PROTOCOL = 'bitdrop/groups/v1'

export type GroupMessage =
  | { t: 'hello'; proofs: string[] }
  | { t: 'rekey'; record: SignedRecord; secret?: string }
  | { t: 'sync'; have: string[]; files: string[] }
  | { t: 'records'; records: SignedRecord[] }
  | { t: 'files'; add: string[]; drop: string[] }
  | { t: 'want'; id: string }
  | { t: 'online'; keys: string[] }

export class GroupSession {
  proofs: string[] | null = null
  authed = false
  rekeyedTo = 0
  readonly files = new Set<string>()
  closed = false

  private constructor(
    readonly socket: PeerSocket,
    readonly peerKey: string,
    readonly handshakeHash: Uint8Array,
    readonly drive: PeerDrive,
    private readonly message: ProtomuxMessage<GroupMessage>
  ) {}

  static open(
    socket: PeerSocket,
    peerKey: string,
    onMessage: (message: GroupMessage, session: GroupSession) => void
  ): GroupSession | null {
    if (!socket.handshakeHash) return null
    const channel = Protomux.from(socket).createChannel({ protocol: GROUP_PROTOCOL })
    if (!channel) return null

    let session: GroupSession | null = null
    const message = channel.addMessage<GroupMessage>({
      encoding: c.json,
      onmessage: (value) => {
        if (!session || session.closed || !value || typeof value !== 'object') return
        try {
          onMessage(value, session)
        } catch (err) {
          console.warn('GroupSession: message handler failed', err)
        }
      }
    })
    const drive = PeerDrive.create(socket)
    if (!drive) return null
    session = new GroupSession(socket, peerKey, socket.handshakeHash, drive, message)
    channel.open()
    return session
  }

  send(message: GroupMessage): void {
    if (this.closed) return
    try {
      this.message.send(message)
    } catch (err) {
      console.warn('GroupSession: send failed', err)
    }
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.authed = false
    this.files.clear()
    this.drive.destroy()
    try {
      this.socket.destroy()
    } catch {}
  }
}
