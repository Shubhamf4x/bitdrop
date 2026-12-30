import b4a from 'b4a'
import { GROUP_LINK_PREFIX, extractGroupCode } from '../../groupLink'

const KEY_BYTES = 32

export interface GroupInvite {
  secret: Uint8Array
  ownerKey: Uint8Array
}

export function encodeGroupLink({ secret, ownerKey }: GroupInvite): string {
  const code = b4a
    .toString(b4a.concat([secret, ownerKey]), 'base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
  return `${GROUP_LINK_PREFIX}${code}`
}

export function decodeGroupLink(value: unknown): GroupInvite | null {
  if (typeof value !== 'string') return null
  const code = extractGroupCode(value)
  if (!code) return null
  const bytes = b4a.from(code.replace(/-/g, '+').replace(/_/g, '/') + '==', 'base64')
  if (bytes.byteLength !== KEY_BYTES * 2) return null
  return {
    secret: b4a.from(bytes.subarray(0, KEY_BYTES)),
    ownerKey: b4a.from(bytes.subarray(KEY_BYTES))
  }
}
