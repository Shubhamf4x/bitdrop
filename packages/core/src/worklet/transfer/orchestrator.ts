import crypto from 'hypercore-crypto'
import {
  createErrorEvent,
  createRoleEvent,
  createStatusEvent,
  TRANSFER_ERROR_CODES,
  type TransferErrorCode,
  type TransferIPCMessage,
  type TransferRole,
  type TransferStatus,
  type StatusEvent
} from '../rpc/events'
import { BadRequestError } from '../rpc/protocol'
import type {
  DisconnectReply,
  DownloadFileRequest,
  DownloadFilesReply,
  HostReply,
  InviteDeviceInput,
  InviteDeviceReply,
  InviteResponseInput,
  InviteResponseReply,
  InitDeviceSecretReply,
  JoinReply,
  RememberVoteInput,
  RememberVoteReply,
  RenamePeerInput,
  SetRelayConfigInput,
  SetRelayConfigReply,
  TestCustomRelayReply,
  ShareFileRequest,
  ShareFilesReply,
  SessionRPC
} from '../rpc/protocol'
import {
  type DownloadComplete,
  type DownloadFailed,
  type DownloadProgress,
  type DownloadRequest,
  type PeerControlMessage,
  type TextOffer,
  type TopicAuth,
  type TopicChallenge,
  type TransferOffer,
  type TransferReady,
  type TransferStart
} from './control-channel'
import { MAX_FILES_PER_TRANSFER } from './control-validation'
import {
  hostProof,
  isHostProof,
  TOPIC_AUTH_VERSION,
  topicProof,
  type TopicAuthRole
} from './topic-auth'
import {
  createDownloadCompleteMessage,
  createDownloadFailedMessage,
  createDownloadProgressMessage,
  createDownloadRequestMessage,
  createDownloadStartEvent,
  createDownloadStatusEvent,
  createPeerDownloadStatusEvent,
  getDownloadFailureMessage,
  type PeerDownloadStatus
} from './download-events'
import type { DownloadLifecycleEvent, DownloaderCallbacks } from './download-events'
import type { DriveChannel } from '@bitdrop/drive'
import { PeerIdentityStore } from './peer-identity-store'
import { TransferSender } from './sender'
import { TransferReceiver } from './receiver'
import { PeerLostError } from './peer-lost-error'
import { TransferSwarm, type PeerSession } from './swarm'
import { cleanFileName } from './file-names'
import { isValidHexKey } from './utils'
import {
  DeviceIdentityStore,
  type DeviceIdentityDefaults,
  type DeviceSecretInit
} from '../identity/device-identity-store'
import { RememberedPeerStore } from '../peers/store'
import { MAX_DISPLAY_NAME_LEN, type RememberedPeer } from '../peers/remembered-peer'
import { RememberCoordinator } from '../peers/remember-coordinator'
import { RecognitionCoordinator } from '../peers/recognition-coordinator'
import { DiscoveryCoordinator } from '../peers/discovery'
import { PairingCoordinator } from '../peers/pairing-coordinator'
import { configureRelay, relayConfigSummary } from '../relay/config'
import { applyCustomRelay } from '../relay/conf'
import { testCustomRelayConnection } from '../relay/testConnection'

function createTransferId(): string {
  return crypto.randomBytes(16).toString('hex')
}

function withCleanName(offer: TransferOffer): TransferOffer {
  return offer.kind === 'text' ? offer : { ...offer, name: cleanFileName(offer.name) }
}

async function tryAsync(label: string, op: () => Promise<unknown>): Promise<void> {
  try {
    await op()
  } catch (err) {
    console.warn(`TransferOrchestrator: ${label} failed`, err)
  }
}

function tryAsyncWithin(label: string, ms: number, op: () => Promise<unknown>): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      console.warn(`TransferOrchestrator: ${label} timed out after ${ms}ms`)
      resolve()
    }, ms)
    tryAsync(label, op).then(() => {
      clearTimeout(timer)
      resolve()
    })
  })
}

const AUTH_TIMEOUT_MS = 10000
const LIFECYCLE_TEARDOWN_TIMEOUT_MS = 5000
const SESSION_END_FLUSH_MS = 150

export class TransferOrchestrator implements SessionRPC {
  private readonly emitIPC: (message: TransferIPCMessage | PeerControlMessage) => void
  private readonly sender = new TransferSender()
  private readonly receiver: TransferReceiver
  private readonly offerPeers = new Map<string, string>()
  private offeringPeer: string | null = null
  private hostProven = false

  private readonly swarm: TransferSwarm

  private activeTransfer: TransferStart | null = null
  private activeTransferReady: TransferReady | null = null
  private readonly pendingServes = new Map<string, DownloadRequest[]>()
  private readonly pendingNonce = new Map<string, string>()
  private readonly authedPeers = new Set<string>()
  private readonly authTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private role: TransferRole | null = null
  private interruptedDownloads: string[] = []
  private currentTopic: string | null = null
  private suspended: boolean = false
  private lifecycleQueue: Promise<unknown> = Promise.resolve()
  private readonly inflight = new Set<AbortController>()

  private readonly deviceIdentityStore: DeviceIdentityStore
  private readonly rememberedStore: RememberedPeerStore
  private readonly recognition: RecognitionCoordinator
  private readonly remember: RememberCoordinator
  private readonly discovery: DiscoveryCoordinator

  private readonly pairing: PairingCoordinator

  constructor(
    emitIPC: (message: TransferIPCMessage | PeerControlMessage) => void,
    identityRoot: string,
    identityDefaults: DeviceIdentityDefaults = {}
  ) {
    this.emitIPC = emitIPC
    this.receiver = new TransferReceiver(`${identityRoot}/downloads.json`)
    void this.receiver.cleanUp()
    this.deviceIdentityStore = new DeviceIdentityStore(identityRoot, identityDefaults)
    this.rememberedStore = new RememberedPeerStore(identityRoot)
    const identityStore = new PeerIdentityStore(identityRoot)
    this.swarm = new TransferSwarm(
      {
        onPeerConnected: (session) => {
          if (this.suspended) return
          this.onPeerConnected(session)
        },
        onPeerDisconnected: (peerKey) => {
          if (this.suspended) return
          this.onPeerDisconnected(peerKey)
        },
        onControlMessage: (message, session) => {
          if (this.suspended) return
          this.onControlMessage(message, session)
        },
        onConnectionType: (peerKey, connectionType) => {
          if (this.suspended) return
          this.sendStatus('connection-type', { peer: peerKey, connectionType })
        },
        onRelayBusy: () => {
          if (this.suspended) return
          this.sendStatus('relay-busy')
        },
        onConnectProgress: ({ stage, reason }) => {
          if (this.suspended) return
          this.sendStatus('connect-progress', { connectStage: stage, connectReason: reason })
        }
      },
      { identityStore, drive: true, isConnected: () => this.authedPeers.size > 0 }
    )
    this.discovery = new DiscoveryCoordinator({
      deviceIdentityStore: this.deviceIdentityStore,
      rememberedStore: this.rememberedStore,
      emit: (event) => this.emitIPC(event)
    })

    this.recognition = new RecognitionCoordinator({
      deviceIdentityStore: this.deviceIdentityStore,
      rememberedStore: this.rememberedStore,
      sendTo: (peerKey, message) => this.swarm.sendTo(peerKey, message),
      getHandshakeHash: (peerKey) => this.swarm.getHandshakeHash(peerKey),
      emit: (event) => this.emitIPC(event)
    })

    this.remember = new RememberCoordinator({
      deviceIdentityStore: this.deviceIdentityStore,
      rememberedStore: this.rememberedStore,
      sendTo: (peerKey, message) => this.swarm.sendTo(peerKey, message),
      getHandshakeHash: (peerKey) => this.swarm.getHandshakeHash(peerKey),
      emit: (event) => {
        this.emitIPC(event)
        if (event.type === 'remember-confirmed') void this.discovery.refresh()
      }
    })

    this.pairing = new PairingCoordinator({
      identityStore,
      deviceIdentityStore: this.deviceIdentityStore,
      rememberedStore: this.rememberedStore,
      emit: (event) => this.emitIPC(event),
      onRememberConfirmed: () => void this.discovery.refresh()
    })

    this.discovery.start()
  }

  hostPairing(): Promise<HostReply> {
    return this.pairing.host()
  }

  joinPairing(topic: string): Promise<JoinReply> {
    return this.pairing.join(topic)
  }

  async stopPairing(): Promise<void> {
    this.pairing.stop()
  }

  private onPeerConnected(session: PeerSession): void {
    this.recognition.onPeerConnected(session.peerKey)
    this.challenge(session)
  }

  private challenge(session: PeerSession): void {
    if (!this.role || this.pendingNonce.has(session.peerKey)) return
    if (this.authedPeers.has(session.peerKey)) return
    const nonce = crypto.randomBytes(32).toString('hex')
    this.pendingNonce.set(session.peerKey, nonce)
    session.controlChannel.send({ type: 'challenge', nonce, authVersion: TOPIC_AUTH_VERSION })
    this.authTimers.set(
      session.peerKey,
      setTimeout(() => {
        this.authTimers.delete(session.peerKey)
        if (!this.authedPeers.has(session.peerKey)) session.socket.destroy()
      }, AUTH_TIMEOUT_MS)
    )
  }

  private clearAuthTimer(peerKey: string): void {
    const timer = this.authTimers.get(peerKey)
    if (timer) {
      clearTimeout(timer)
      this.authTimers.delete(peerKey)
    }
  }

  rememberVote(input: RememberVoteInput): Promise<RememberVoteReply> {
    return this.remember.vote(input)
  }

  peersList(): Promise<RememberedPeer[]> {
    return this.rememberedStore.list()
  }

  async forgetPeer(pubkey: string): Promise<void> {
    await this.rememberedStore.forget(pubkey)
    this.discovery.forget(pubkey)
  }

  renamePeer(input: RenamePeerInput): Promise<RememberedPeer | null> {
    if (!input || typeof input !== 'object') throw new BadRequestError('Missing rename input')
    if (!isValidHexKey(input.remoteDevicePubkey)) {
      throw new BadRequestError('Invalid remoteDevicePubkey')
    }
    if (typeof input.displayName !== 'string') throw new BadRequestError('Missing displayName')
    const displayName = input.displayName.trim()
    if (displayName.length === 0) throw new BadRequestError('Missing displayName')
    if (displayName.length > MAX_DISPLAY_NAME_LEN) {
      throw new BadRequestError('displayName is too long')
    }
    return this.rememberedStore.rename(input.remoteDevicePubkey, displayName)
  }

  async initDeviceSecret(init: DeviceSecretInit): Promise<InitDeviceSecretReply> {
    const secretKey = await this.deviceIdentityStore.provideSecret(init)
    return { secretKey }
  }

  inviteDevice(input: InviteDeviceInput): Promise<InviteDeviceReply> {
    return this.discovery.invite(
      input.remoteDevicePubkey,
      input.topic,
      input.fileCount,
      input.textCount,
      input.totalSize
    )
  }

  respondToInvite(input: InviteResponseInput): Promise<InviteResponseReply> {
    return this.discovery.respondToInvite(input.remoteDevicePubkey, input.topic, input.response)
  }

  private onPeerDisconnected(peerKey: string | null): void {
    const wasConnected = peerKey !== null && this.authedPeers.has(peerKey)
    if (peerKey) {
      this.pendingNonce.delete(peerKey)
      this.pendingServes.delete(peerKey)
      this.authedPeers.delete(peerKey)
      this.clearAuthTimer(peerKey)
      this.recognition.onPeerDisconnected(peerKey)
      this.remember.onPeerDisconnected(peerKey)
    }
    if (!wasConnected) return
    const peers = this.authedPeers.size
    this.sendStatus('peer-disconnected', { peer: peerKey, peers })
    this.sendStatus(peers > 0 ? 'peer-connected' : 'joined', { peers })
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
    const authed = this.authedPeers.has(session.peerKey)
    if (message.type === 'session-end') {
      if (authed) this.sendStatus('peer-session-ended', { peer: session.peerKey })
      return
    }
    if (message.type === 'recognition') {
      void this.recognition.handleRecognition(message, session.peerKey)
      return
    }
    if (message.type === 'pairing-info') {
      if (authed) void this.remember.handlePairingInfo(message, session)
      return
    }
    if (message.type === 'remember-vote') {
      if (authed) this.remember.handleRememberVote(message, session.peerKey)
      return
    }

    if (message.type === 'transfer-start' || message.type === 'transfer-ready') {
      if (this.role !== 'receiver') {
        console.warn(`TransferOrchestrator: dropping inbound ${message.type} in role=${this.role}`)
        return
      }
      if (!authed) {
        console.warn(`TransferOrchestrator: dropping ${message.type} from unauthenticated peer`)
        return
      }
      if (message.type === 'transfer-ready') this.acceptOffer(message, session)
      else if (this.mayOffer(session)) this.emitIPC(message)
      return
    }

    if (this.role !== 'sender') {
      console.warn(`TransferOrchestrator: dropping inbound ${message.type} in role=${this.role}`)
      return
    }

    if (message.type === 'download-request') {
      this.serve(message, session)
      return
    }
    if (!authed) return

    switch (message.type) {
      case 'download-progress':
        this.forwardPeerDownloadStatus('peer-download-progress', message, session)
        return
      case 'download-complete':
        this.forwardPeerDownloadStatus('peer-downloaded', message, session)
        return
      case 'download-failed':
        this.forwardPeerDownloadStatus('peer-download-failed', message, session)
        return
      default:
        return
    }
  }

  private mayOffer(session: PeerSession): boolean {
    const current = this.offeringPeer
    if (current === null || current === session.peerKey) return true
    return !this.hostProven && !this.authedPeers.has(current)
  }

  private acceptOffer(message: TransferReady, session: PeerSession): void {
    const { transferId, files } = message
    const proven =
      message.hostProof !== undefined &&
      session.handshakeHash !== null &&
      this.currentTopic !== null &&
      isHostProof(message.hostProof, session.handshakeHash, this.currentTopic)
    if (!proven && !this.mayOffer(session)) {
      console.warn('TransferOrchestrator: ignoring offers from a second sender')
      return
    }

    const replacesOffers = proven && !this.hostProven && this.offeringPeer !== null
    if (replacesOffers) {
      for (const fileId of this.receiver.activeDownloadIds()) this.receiver.pause(fileId)
      this.offerPeers.clear()
    }
    if (proven) this.hostProven = true
    this.offeringPeer = session.peerKey
    this.offerPeers.set(transferId, session.peerKey)
    this.emitIPC({
      type: 'transfer-ready',
      transferId,
      files: files.map(withCleanName),
      peer: session.peerKey,
      ...(replacesOffers ? { replacesOffers } : {})
    })
  }

  private serve(message: DownloadRequest, session: PeerSession): void {
    if (!this.authedPeers.has(session.peerKey)) {
      if (!this.pendingNonce.has(session.peerKey)) {
        console.warn('TransferOrchestrator: refused download from unauthenticated peer')
        return
      }
      const queue = this.pendingServes.get(session.peerKey) ?? []

      if (queue.length >= MAX_FILES_PER_TRANSFER) return
      queue.push(message)

      this.pendingServes.set(session.peerKey, queue)

      return
    }
    this.forwardPeerDownloadStatus('peer-download-started', message, session)
    if (!session.drive) return
    session.drive
      .serve(message.fileId, message.fileName, this.sender.localPath(message.fileId), () =>
        this.sender.isUnchanged(message.fileId)
      )
      .catch((err) =>
        console.warn(
          'TransferOrchestrator: drive send stopped',
          message.fileName,
          err instanceof Error ? err.message : String(err)
        )
      )
  }

  private async driveChannelFor(file: DownloadFileRequest): Promise<DriveChannel> {
    const peerKey = this.offerPeers.get(file.transferId)
    const drive = peerKey ? this.swarm.getSession(peerKey)?.drive : null
    if (!drive) throw new PeerLostError()
    if (!(await drive.supported.catch(() => false))) {
      throw new Error('Sender is running an older version of Bitdrop and needs to update')
    }
    return drive.session(file.fileId)
  }

  private setRole(role: TransferRole | null): void {
    if (this.role === role) return
    this.role = role
    this.emitIPC(createRoleEvent(role))
  }

  private forwardPeerDownloadStatus(
    state: PeerDownloadStatus,
    message: DownloadRequest | DownloadProgress | DownloadComplete | DownloadFailed,
    session: PeerSession
  ): void {
    this.sendStatus(state, createPeerDownloadStatusEvent(message, session))
  }

  private sendStatus(state: TransferStatus, extra: Partial<StatusEvent> = {}): void {
    this.emitIPC(createStatusEvent(state, extra))
  }

  private sendError(
    message: string,
    code: TransferErrorCode = TRANSFER_ERROR_CODES.transferFailed
  ): void {
    this.emitIPC(createErrorEvent(message, code))
  }

  private sendToAuthed(message: PeerControlMessage): void {
    for (const session of this.swarm.sessions) {
      if (this.authedPeers.has(session.peerKey)) session.controlChannel.send(message)
    }
  }

  private resetPeerAuth(): void {
    for (const timer of this.authTimers.values()) clearTimeout(timer)
    this.authTimers.clear()
    this.authedPeers.clear()
    this.pendingNonce.clear()
    this.pendingServes.clear()
  }

  private forgetOffers(): void {
    this.offerPeers.clear()
    this.offeringPeer = null
    this.hostProven = false
  }

  private onDownloadStart(event: DownloadLifecycleEvent): void {
    this.sendStatus('downloading', createDownloadStartEvent(event))
    this.sendToAuthed(createDownloadRequestMessage(event))
  }

  private onDownloadProgress(event: DownloadLifecycleEvent): void {
    this.sendStatus('download-progress', createDownloadStatusEvent(event))
    this.sendToAuthed(createDownloadProgressMessage(event))
  }

  private onDownloadComplete(event: DownloadLifecycleEvent): void {
    this.sendStatus('downloaded', createDownloadStatusEvent(event))
    this.sendToAuthed(createDownloadCompleteMessage(event))
  }

  private onDownloadError(event: DownloadLifecycleEvent): void {
    const message = getDownloadFailureMessage(event)

    this.sendStatus('download-failed', {
      ...createDownloadStatusEvent(event),
      message
    })
    this.sendToAuthed(createDownloadFailedMessage({ ...event, message }))
    if (!event.resumable && !event.cancelled) {
      this.sendError(message, TRANSFER_ERROR_CODES.downloadFailed)
    }
  }

  private getDownloaderCallbacks(): DownloaderCallbacks {
    return {
      onFileStart: (event) => this.onDownloadStart(event),
      onFileProgress: (event) => this.onDownloadProgress(event),
      onFileComplete: (event) => this.onDownloadComplete(event),
      onFileError: (event) => this.onDownloadError(event)
    }
  }

  async host(): Promise<HostReply> {
    const topic = this.swarm.generateKey()
    this.currentTopic = topic
    return { topic }
  }

  async join(topic: string): Promise<JoinReply> {
    if (typeof topic !== 'string' || topic.length === 0) {
      throw new BadRequestError('Missing topic')
    }
    if (!isValidHexKey(topic)) {
      throw new BadRequestError('Invalid topic format', TRANSFER_ERROR_CODES.invalidTopic)
    }
    if (this.role === 'sender') {
      throw new BadRequestError('Cannot join a session while sharing files')
    }
    if (this.currentTopic === topic) {
      await this.swarm.join(topic)
      this.sendStatus('joined', { peers: this.authedPeers.size })
      return { state: 'joined' }
    }
    if (this.currentTopic) {
      throw new BadRequestError('Already in a session. Disconnect first.')
    }

    this.setRole('receiver')
    this.sendStatus('joining')
    this.currentTopic = topic
    try {
      await this.swarm.join(topic)
    } catch (err) {
      this.currentTopic = null
      this.setRole(null)
      this.sendStatus('disconnected')
      throw err
    }
    this.sendStatus('joined')
    return { state: 'joined' }
  }

  async shareFiles(requests: ShareFileRequest[]): Promise<ShareFilesReply> {
    if (!Array.isArray(requests) || requests.length === 0) {
      throw new BadRequestError('Missing items to share')
    }
    if (this.suspended) {
      throw new BadRequestError('Cannot share items while suspended')
    }

    if (this.role === 'receiver') {
      await this.disconnect()
    }

    await this.sender.reset()

    try {
      const fileRequests = requests.filter((r) => r.kind !== 'text')
      const textRequests = requests.filter((r) => r.kind === 'text')

      const { files, totalBytes, errors, failedPaths } = await this.sender.scanFiles(fileRequests)
      for (const error of errors) this.sendError(error)

      if (files.length === 0 && textRequests.length === 0) {
        this.sendError('No valid items were selected to share.')
        return { acceptedFiles: 0, failedPaths }
      }

      this.setRole('sender')
      for (const session of this.swarm.sessions) this.challenge(session)

      const transferId = createTransferId()
      this.activeTransfer = {
        type: 'transfer-start',
        transferId,
        totalFiles: files.length + textRequests.length,
        totalBytes
      }
      this.activeTransferReady = null
      this.sendToAuthed(this.activeTransfer)
      this.sendStatus('sharing', { transferId })

      const offers: TransferOffer[] = this.sender.buildOffers(files, transferId)

      for (const req of textRequests) {
        if (!req.content || req.content.trim() === '') continue
        const textOffer: TextOffer = {
          id: createTransferId(),
          transferId,
          kind: 'text',
          content: req.content
        }
        offers.push(textOffer)
      }

      this.activeTransferReady = { type: 'transfer-ready', transferId, files: offers }
      for (const session of this.swarm.sessions) this.offerTo(session)

      return { acceptedFiles: offers.length, failedPaths }
    } catch (err) {
      this.activeTransfer = null
      this.activeTransferReady = null
      this.setRole(null)
      throw err
    }
  }

  private answerChallenge(message: TopicChallenge, session: PeerSession): void {
    if (message.authVersion !== TOPIC_AUTH_VERSION) return
    if (!this.currentTopic || !session.handshakeHash) return
    const role: TopicAuthRole = this.role === 'receiver' ? 'receiver' : 'sender'
    session.controlChannel.send({
      type: 'auth',
      authVersion: TOPIC_AUTH_VERSION,
      proof: topicProof(this.currentTopic, message.nonce, session.handshakeHash, role)
    })
  }

  private expectedProof(
    message: TopicAuth,
    nonce: string,
    session: PeerSession,
    prover: TopicAuthRole
  ): string | null {
    if (!this.currentTopic || !session.handshakeHash) return null
    if (message.authVersion !== TOPIC_AUTH_VERSION) return null
    return topicProof(this.currentTopic, nonce, session.handshakeHash, prover)
  }

  private verifyAuth(message: TopicAuth, session: PeerSession): void {
    if (!this.role) return
    const nonce = this.pendingNonce.get(session.peerKey)
    if (!nonce) return
    const prover: TopicAuthRole = this.role === 'sender' ? 'receiver' : 'sender'
    const expected = this.expectedProof(message, nonce, session, prover)
    if (!expected) {
      if (this.role === 'sender') this.sendStatus('peer-unauthenticated', { peer: session.peerKey })
      return
    }
    if (message.proof !== expected) {
      this.clearAuthTimer(session.peerKey)
      if (message.proof === this.expectedProof(message, nonce, session, this.role)) return
      console.warn('TransferOrchestrator: peer failed topic auth', session.peerKey)
      if (session.refuse) session.refuse()
      else session.socket.destroy()
      return
    }

    this.pendingNonce.delete(session.peerKey)
    this.clearAuthTimer(session.peerKey)
    if (this.authedPeers.has(session.peerKey)) return
    this.authedPeers.add(session.peerKey)
    this.sendStatus('peer-connected', { peer: session.peerKey, peers: this.authedPeers.size })
    if (this.role === 'receiver') return

    this.sendStatus('peer-authenticated', { peer: session.peerKey })
    this.releaseOffers(session)
  }

  private releaseOffers(session: PeerSession): void {
    if (this.activeTransfer) session.controlChannel.send(this.activeTransfer)
    this.offerTo(session)

    const queued = this.pendingServes.get(session.peerKey)
    this.pendingServes.delete(session.peerKey)
    for (const request of queued ?? []) this.serve(request, session)
  }

  private offerTo(session: PeerSession): void {
    if (!this.authedPeers.has(session.peerKey)) return
    if (!this.activeTransferReady) return
    const hostSecretKey = this.swarm.hostSecretKey
    session.controlChannel.send({
      ...this.activeTransferReady,
      ...(hostSecretKey && session.handshakeHash
        ? { hostProof: hostProof(session.handshakeHash, hostSecretKey) }
        : {})
    })
  }

  async downloadFiles(files: DownloadFileRequest[]): Promise<DownloadFilesReply> {
    if (!Array.isArray(files) || files.length === 0) {
      throw new BadRequestError('Missing files to download')
    }
    if (this.suspended) {
      await this.resume()
    }

    const controller = new AbortController()
    this.inflight.add(controller)
    try {
      const results = await this.receiver.downloadFiles(
        files,
        this.getDownloaderCallbacks(),
        (file) => this.driveChannelFor(file),
        controller.signal
      )
      return { files: results }
    } finally {
      this.inflight.delete(controller)
    }
  }

  async pauseDownload(fileId: string): Promise<void> {
    if (typeof fileId !== 'string' || fileId.length === 0) {
      throw new BadRequestError('Missing fileId')
    }
    const active = this.receiver.activeDownloadIds()
    if (!this.receiver.pause(fileId)) {
      throw new BadRequestError(
        `pauseDownload: no active download for "${fileId}". Active: [${active.join(', ')}]`
      )
    }
  }

  abortInFlight(): void {
    this.discovery.cancelWaiters()
    for (const session of this.swarm.sessions) session.drive?.cancel()
    for (const controller of this.inflight) controller.abort()
  }

  private async announceSessionEnd(): Promise<void> {
    const sessions = this.swarm.sessions
    if (sessions.length === 0) return
    for (const session of sessions) {
      try {
        session.controlChannel.send({ type: 'session-end' })
      } catch (err) {
        console.warn('TransferOrchestrator: session-end send failed', err)
      }
    }
    await new Promise((resolve) => setTimeout(resolve, SESSION_END_FLUSH_MS))
  }

  async disconnect(): Promise<DisconnectReply> {
    this.suspended = true
    await this.announceSessionEnd()
    this.abortInFlight()
    this.recognition.reset()
    this.remember.reset()
    try {
      this.activeTransfer = null
      this.activeTransferReady = null
      this.currentTopic = null
      this.forgetOffers()
      this.resetPeerAuth()
      this.interruptedDownloads = []

      await this.swarm.endSession()
      await this.sender.reset()
      await this.receiver.reset()

      this.setRole(null)
      this.sendStatus('disconnected')
      return { state: 'disconnected' }
    } finally {
      this.suspended = false
    }
  }

  async closePeers(): Promise<void> {
    await this.announceSessionEnd()
    this.abortInFlight()
    this.recognition.reset()
    this.remember.reset()
    this.currentTopic = null
    this.forgetOffers()
    this.resetPeerAuth()
    this.interruptedDownloads = []
    await this.swarm.endSession()
    await this.receiver.discardPartials()
  }

  async setRelayConfig(input: SetRelayConfigInput): Promise<SetRelayConfigReply> {
    configureRelay({
      enabled: input.enabled,
      customFallback: input.customRelayFallback
    })
    if (input.customRelay !== undefined) applyCustomRelay(input.customRelay)
    const { enabled, keyCount } = relayConfigSummary()
    return { enabled, keyCount }
  }

  testCustomRelay(): Promise<TestCustomRelayReply> {
    return testCustomRelayConnection()
  }

  private enqueueLifecycle(op: () => Promise<void>): Promise<void> {
    const next = this.lifecycleQueue.then(op, op)
    this.lifecycleQueue = next.catch(() => {})
    return next
  }

  suspend(): Promise<void> {
    return this.enqueueLifecycle(async () => {
      if (this.suspended) return

      this.suspended = true
      this.interruptedDownloads = this.receiver.activeDownloadIds()
      this.abortInFlight()
      for (const peer of this.authedPeers) this.sendStatus('peer-disconnected', { peer, peers: 0 })
      this.resetPeerAuth()
      this.recognition.reset()
      this.remember.reset()

      await tryAsyncWithin('discovery.stop (suspend)', LIFECYCLE_TEARDOWN_TIMEOUT_MS, () =>
        this.discovery.stop()
      )
      await tryAsyncWithin('swarm.suspendTransport (suspend)', LIFECYCLE_TEARDOWN_TIMEOUT_MS, () =>
        this.swarm.suspendTransport()
      )
    })
  }

  resume(): Promise<void> {
    return this.enqueueLifecycle(async () => {
      if (!this.suspended) return

      this.suspended = false
      this.discovery.start()

      const interrupted = this.interruptedDownloads
      this.interruptedDownloads = []
      for (const fileId of interrupted) {
        this.sendStatus('download-failed', { fileId, resumable: true, message: 'Interrupted' })
      }

      if (!this.currentTopic) return

      this.sendStatus('joined', { peers: this.authedPeers.size })

      try {
        await this.swarm.join(this.currentTopic)
      } catch (err) {
        console.warn('TransferOrchestrator: swarm.join (resume) failed', err)
        this.sendError(err instanceof Error ? err.message : String(err))
      }
    })
  }

  async destroy(): Promise<void> {
    this.abortInFlight()
    this.recognition.reset()
    this.remember.reset()
    this.activeTransfer = null
    this.activeTransferReady = null
    this.currentTopic = null
    this.setRole(null)

    await tryAsync('discovery.stop', () => this.discovery.stop())
    await tryAsync('swarm.endSession', () => this.swarm.endSession())
    await tryAsync('pairing.destroy', () => this.pairing.destroy())
    await tryAsync('swarm.destroy', () => this.swarm.destroy())
    await tryAsync('rememberedStore.close', () => this.rememberedStore.close())
    await tryAsync('sender.reset', () => this.sender.reset())
    await tryAsync('receiver.destroy', () => this.receiver.destroy())
  }
}
