import b4a from 'b4a'
import crypto from 'hypercore-crypto'
import { isDeviceType, type DeviceType } from '../identity/device-type'
import { isValidHexKey } from '../transfer/utils'
import { isCleanFileName } from '../transfer/file-names'
import { isCleanLabel } from './names'
import { MAX_GROUP_NAME_LEN, MAX_MEMBER_NAME_LEN } from './types'

const RECORD_CONTEXT = b4a.from('bitdrop/group/record/v1')
const GROUP_ID_CONTEXT = b4a.from('bitdrop/group/id/v1')
const SECRET_HASH_CONTEXT = b4a.from('bitdrop/group/secret-hash/v1')
const TOPIC_CONTEXT = b4a.from('bitdrop/group/topic/v1')
const PROOF_CONTEXT = b4a.from('bitdrop/group/proof/v1')

export const MAX_KEYS_PER_RECORD = 5_000
const SIGNATURE_RE = /^[0-9a-f]{128}$/
const LOWER_HEX_KEY = /^[0-9a-f]{64}$/

export interface KeyPair {
  publicKey: Uint8Array
  secretKey: Uint8Array
}

export interface InfoContent {
  kind: 'info'
  signer: string
  name: string
  at: number
}

export interface MemberContent {
  kind: 'member'
  signer: string
  name: string
  deviceType: DeviceType
  left: boolean
  at: number
}

export interface FileContent {
  kind: 'file'
  signer: string
  name: string
  size: number
  hash: string
  nonce: string
  at: number
}

export interface DeleteContent {
  kind: 'delete'
  signer: string
  fileId: string
  at: number
}

export interface EpochContent {
  kind: 'epoch'
  signer: string
  epoch: number
  secretHash: string
  members: string[]
  removed: string[]
  at: number
}

export type RecordContent = InfoContent | MemberContent | FileContent | DeleteContent | EpochContent

export interface SignedRecord {
  p: unknown[]
  s: string
}

export interface VerifiedRecord<T extends RecordContent = RecordContent> {
  id: string
  content: T
  signed: SignedRecord
}

const hex = (bytes: Uint8Array): string => b4a.toString(bytes, 'hex')

function toFields(content: RecordContent): unknown[] {
  switch (content.kind) {
    case 'info':
      return ['info', content.signer, content.name, content.at]
    case 'member':
      return [
        'member',
        content.signer,
        content.name,
        content.deviceType,
        content.left ? 1 : 0,
        content.at
      ]
    case 'file':
      return [
        'file',
        content.signer,
        content.name,
        content.size,
        content.hash,
        content.nonce,
        content.at
      ]
    case 'delete':
      return ['delete', content.signer, content.fileId, content.at]
    case 'epoch':
      return [
        'epoch',
        content.signer,
        content.epoch,
        content.secretHash,
        content.members,
        content.removed,
        content.at
      ]
  }
}

function isKey(value: unknown): value is string {
  return typeof value === 'string' && LOWER_HEX_KEY.test(value) && isValidHexKey(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isKeyList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= MAX_KEYS_PER_RECORD && value.every(isKey)
}

function fromFields(p: unknown[]): RecordContent | null {
  const [kind, signer] = p
  if (!isKey(signer)) return null

  if (kind === 'info' && p.length === 4) {
    const [, , name, at] = p
    if (!isCleanLabel(name, MAX_GROUP_NAME_LEN) || !isCount(at)) return null
    return { kind, signer, name, at }
  }
  if (kind === 'member' && p.length === 6) {
    const [, , name, deviceType, left, at] = p
    if (!isCleanLabel(name, MAX_MEMBER_NAME_LEN) || !isDeviceType(deviceType)) return null
    if ((left !== 0 && left !== 1) || !isCount(at)) return null
    return { kind, signer, name, deviceType, left: left === 1, at }
  }
  if (kind === 'file' && p.length === 7) {
    const [, , name, size, hash, nonce, at] = p
    if (!isCleanFileName(name) || !isCount(size) || !isKey(hash)) return null
    if (!isKey(nonce) || !isCount(at)) return null
    return { kind, signer, name, size, hash, nonce, at }
  }
  if (kind === 'delete' && p.length === 4) {
    const [, , fileId, at] = p
    if (!isKey(fileId) || !isCount(at)) return null
    return { kind, signer, fileId, at }
  }
  if (kind === 'epoch' && p.length === 7) {
    const [, , epoch, secretHash, members, removed, at] = p
    if (!isCount(epoch) || epoch === 0 || !isKey(secretHash)) return null
    if (!isKeyList(members) || !isKeyList(removed) || !isCount(at)) return null
    return { kind, signer, epoch, secretHash, members, removed, at }
  }
  return null
}

function recordDigest(groupId: string, fields: unknown[]): Uint8Array {
  return crypto.hash([
    RECORD_CONTEXT,
    b4a.from(groupId, 'hex'),
    b4a.from(JSON.stringify(fields), 'utf8')
  ])
}

export function signRecord<T extends RecordContent>(
  groupId: string,
  content: T,
  keyPair: KeyPair
): VerifiedRecord<T> {
  const p = toFields(content)
  const digest = recordDigest(groupId, p)
  return {
    id: hex(digest),
    content,
    signed: { p, s: hex(crypto.sign(digest, keyPair.secretKey)) }
  }
}

export function verifyRecord(groupId: string, value: unknown): VerifiedRecord | null {
  if (!value || typeof value !== 'object') return null
  const { p, s } = value as { p?: unknown; s?: unknown }
  if (!Array.isArray(p) || typeof s !== 'string' || !SIGNATURE_RE.test(s)) return null
  const content = fromFields(p)
  if (!content) return null
  const digest = recordDigest(groupId, p)
  if (!crypto.verify(digest, b4a.from(s, 'hex'), b4a.from(content.signer, 'hex'))) return null
  return { id: hex(digest), content, signed: { p, s } }
}

export function groupIdFor(ownerKey: Uint8Array): string {
  return hex(crypto.hash([GROUP_ID_CONTEXT, ownerKey]))
}

export function secretHashFor(secret: Uint8Array): string {
  return hex(crypto.hash([SECRET_HASH_CONTEXT, secret]))
}

export function topicFor(secret: Uint8Array): Uint8Array {
  return crypto.discoveryKey(crypto.hash([TOPIC_CONTEXT, secret]))
}

export function membershipProof(
  secret: Uint8Array,
  handshakeHash: Uint8Array,
  proverKey: Uint8Array
): string {
  return hex(crypto.hash([PROOF_CONTEXT, secret, handshakeHash, proverKey]))
}
