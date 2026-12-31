import crypto from 'hypercore-crypto'
import b4a from 'b4a'

export const TOPIC_AUTH_VERSION = 2

export type TopicAuthRole = 'sender' | 'receiver'

const TOPIC_AUTH_CONTEXT = b4a.from('bitdrop/topic-auth/v2')

const HOST_PROOF_CONTEXT = b4a.from('bitdrop/host-proof/v1')

const ROLE_TAG: Record<TopicAuthRole, Uint8Array> = {
  sender: b4a.from([1]),
  receiver: b4a.from([2])
}

export function topicProof(
  topicHex: string,
  nonceHex: string,
  handshakeHash: Uint8Array,
  role: TopicAuthRole
): string {
  return b4a.toString(
    crypto.hash([
      TOPIC_AUTH_CONTEXT,
      ROLE_TAG[role],
      b4a.from(topicHex, 'hex'),
      handshakeHash,
      b4a.from(nonceHex, 'hex')
    ]),
    'hex'
  )
}

function hostChallenge(handshakeHash: Uint8Array): Uint8Array {
  return crypto.hash([HOST_PROOF_CONTEXT, handshakeHash])
}

export function hostProof(handshakeHash: Uint8Array, hostSecretKey: Uint8Array): string {
  return b4a.toString(crypto.sign(hostChallenge(handshakeHash), hostSecretKey), 'hex')
}

export function isHostProof(proof: string, handshakeHash: Uint8Array, topicHex: string): boolean {
  try {
    return crypto.verify(
      hostChallenge(handshakeHash),
      b4a.from(proof, 'hex'),
      b4a.from(topicHex, 'hex')
    )
  } catch {
    return false
  }
}
