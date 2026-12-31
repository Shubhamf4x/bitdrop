import crypto from 'hypercore-crypto'
import b4a from 'b4a'
import { TransferSwarm, type PeerSession } from '../transfer/swarm'
import type { PeerIdentityStore } from '../transfer/peer-identity-store'
import type { PeerControlMessage, TopicAuth, TopicChallenge } from '../transfer/control-channel'
import { TOPIC_AUTH_VERSION, topicProof, type TopicAuthRole } from '../transfer/topic-auth'
import { isValidHexKey } from '../transfer/utils'
import { RememberCoordinator } from './remember-coordinator'
import type { RememberedPeerStore } from './store'
import type { DeviceIdentityStore } from '../identity/device-identity-store'
import {
  createPairingPeerConnectedEvent,
  TRANSFER_ERROR_CODES,
  type TransferIPCMessage
} from '../rpc/events'
import {
  BadRequestError,
  type HostReply,
  type JoinReply,
  type RememberVoteInput,
  type RememberVoteReply
} from '../rpc/protocol'

const FAREWELL_MS = 1_500

export interface PairingCoordinatorDeps {
  identityStore: PeerIdentityStore
  deviceIdentityStore: DeviceIdentityStore
  rememberedStore: RememberedPeerStore
  emit: (event: TransferIPCMessage) => void
  onRememberConfirmed: () => void
}

export class PairingCoordinator {
  private readonly swarm: TransferSwarm
  private readonly remember: RememberCoordinator
  private readonly emit: (event: TransferIPCMessage) => void
  private topic: string | null = null
  private role: TopicAuthRole = 'sender'
  private readonly nonces = new Map<string, string>()
  private readonly authed = new Set<string>()
  private isPaired = false
  private farewell: ReturnType<typeof setTimeout> | null = null

  constructor(deps: PairingCoordinatorDeps) {
    this.emit = deps.emit
    this.swarm = new TransferSwarm(
      {
        onPeerConnected: (session) => this.onPeerConnected(session),
        onPeerDisconnected: (peerKey) => this.onPeerDisconnected(peerKey),
        onControlMessage: (message, session) => this.onControlMessage(message, session)
      },
      { identityStore: deps.identityStore, isConnected: () => this.authed.size > 0 }
    )
    this.remember = new RememberCoordinator({
      deviceIdentityStore: deps.deviceIdentityStore,
      rememberedStore: deps.rememberedStore,
      sendTo: (peerKey, message) => this.swarm.sendTo(peerKey, message),
      getHandshakeHash: (peerKey) => this.swarm.getHandshakeHash(peerKey),
      emit: (event) => {
        this.emit(event)
        if (event.type !== 'remember-confirmed') return
        deps.onRememberConfirmed()
        this.finish()
      }
    })
  }

  async host(): Promise<HostReply> {
    this.close()
    const topic = this.swarm.generateKey()
    this.topic = topic
    this.role = 'sender'
    return { topic }
  }

  async join(topic: string): Promise<JoinReply> {
    if (typeof topic !== 'string' || !isValidHexKey(topic)) {
      throw new BadRequestError('Invalid topic format', TRANSFER_ERROR_CODES.invalidTopic)
    }
    this.close()
    this.topic = topic
    this.role = 'receiver'
    await this.swarm.join(topic)
    if (this.topic !== topic) await this.swarm.endSession()
    return { state: 'joined' }
  }

  stop(): void {
    if (!this.isPaired) this.close()
  }

  private finish(): void {
    this.isPaired = true
    this.farewell ??= setTimeout(() => this.close(), FAREWELL_MS)
  }

  private close(): void {
    if (this.farewell) clearTimeout(this.farewell)
    this.farewell = null
    this.isPaired = false
    if (this.topic === null) return
    this.topic = null
    this.nonces.clear()
    this.authed.clear()
    this.remember.reset()
    this.swarm
      .endSession()
      .catch((err) => console.warn('PairingCoordinator: could not close pairing', err))
  }

  async destroy(): Promise<void> {
    this.close()
    await this.swarm.destroy()
  }

  vote(input: RememberVoteInput): Promise<RememberVoteReply> {
    return this.remember.vote(input)
  }

  private onPeerConnected(session: PeerSession): void {
    const nonce = b4a.toString(crypto.randomBytes(32), 'hex')
    this.nonces.set(session.peerKey, nonce)
    session.controlChannel.send({ type: 'challenge', nonce, authVersion: TOPIC_AUTH_VERSION })
  }

  private onPeerDisconnected(peerKey: string | null): void {
    if (!peerKey) return
    this.nonces.delete(peerKey)
    this.authed.delete(peerKey)
    this.remember.onPeerDisconnected(peerKey)
  }

  private onControlMessage(message: PeerControlMessage, session: PeerSession): void {
    if (message.type === 'challenge') {
      this.answerChallenge(message, session)
      return
    }
    if (message.type === 'auth') {
      this.verifyAuth(message, session)
      return
    }
    if (!this.authed.has(session.peerKey)) return
    if (message.type === 'pairing-info') {
      void this.remember.handlePairingInfo(message, session)
      return
    }
    if (message.type === 'remember-vote') {
      this.remember.handleRememberVote(message, session.peerKey)
    }
  }

  private answerChallenge(message: TopicChallenge, session: PeerSession): void {
    if (message.authVersion !== TOPIC_AUTH_VERSION) return
    if (!this.topic || !session.handshakeHash) return
    session.controlChannel.send({
      type: 'auth',
      authVersion: TOPIC_AUTH_VERSION,
      proof: topicProof(this.topic, message.nonce, session.handshakeHash, this.role)
    })
  }

  private verifyAuth(message: TopicAuth, session: PeerSession): void {
    const nonce = this.nonces.get(session.peerKey)
    if (!nonce || !this.topic || !session.handshakeHash) return
    if (message.authVersion !== TOPIC_AUTH_VERSION) return
    this.nonces.delete(session.peerKey)
    const prover: TopicAuthRole = this.role === 'sender' ? 'receiver' : 'sender'
    if (message.proof !== topicProof(this.topic, nonce, session.handshakeHash, prover)) {
      console.warn('PairingCoordinator: peer does not have the pairing code')
      if (session.refuse) session.refuse()
      else session.socket.destroy()
      return
    }
    if (this.isPaired || this.authed.size > 0) {
      session.socket.destroy()
      return
    }
    this.authed.add(session.peerKey)
    this.startPairing(this.topic, session.peerKey)
  }

  private startPairing(topic: string, peerKey: string): void {
    this.emit(createPairingPeerConnectedEvent(peerKey))
    this.remember.onPeerConnected(peerKey)
    void this.remember.vote({ transferId: topic, peerKey, vote: 'remember', isMine: false })
  }
}
