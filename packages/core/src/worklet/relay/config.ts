import b4a from 'b4a'

interface RelayEntry {
  key: Uint8Array
  host: string
  utcOffset: number | null
}

interface RelayState {
  enabled: boolean
  relays: RelayEntry[]
  customRelays: RelayEntry[]
  customConfigured: boolean
  customFallback: boolean
  busyUntil: Map<string, number>
}

const state: RelayState = {
  enabled: false,
  relays: [],
  customRelays: [],
  customConfigured: false,
  customFallback: false,
  busyUntil: new Map()
}

const BUSY_TTL_MS = 10 * 60 * 1000

let relayLoader: (() => void) | null = null

export function registerRelayLoader(load: () => void): void {
  relayLoader = load
}

interface RelayEntryInput {
  keyHex: string
  host: string
  utcOffset?: number
}

export interface RelayConfigInput {
  enabled?: boolean
  relays?: readonly RelayEntryInput[]
  customRelays?: readonly RelayEntryInput[]
  customConfigured?: boolean
  customFallback?: boolean
}

function bareHost(host: string): string {
  let bare = host.replace(/^wss?:\/\//, '').replace(/\/.*$/, '')
  if (bare.startsWith('[')) {
    bare = bare.replace(/^\[([^\]]*)\].*$/, '$1')
  } else if ((bare.match(/:/g) ?? []).length === 1) {
    bare = bare.replace(/:\d+$/, '')
  }
  return bare.toLowerCase()
}

function toRelayEntry({ keyHex, host, utcOffset }: RelayEntryInput): RelayEntry {
  return { key: b4a.from(keyHex, 'hex'), host: bareHost(host), utcOffset: utcOffset ?? null }
}

export function configureRelay(input: RelayConfigInput): void {
  if (typeof input.enabled === 'boolean') {
    state.enabled = input.enabled
  }

  if (input.relays) {
    state.relays = input.relays.map(toRelayEntry)
    state.busyUntil.clear()
  }

  if (input.customRelays) {
    state.customRelays = input.customRelays.map(toRelayEntry)
    state.busyUntil.clear()
  }

  if (typeof input.customConfigured === 'boolean') {
    state.customConfigured = input.customConfigured
  }

  if (typeof input.customFallback === 'boolean') {
    state.customFallback = input.customFallback
  }

  if (state.enabled) relayLoader?.()
}

export function relayConfigSummary(): { enabled: boolean; keyCount: number } {
  return {
    enabled: state.enabled,
    keyCount: state.relays.length + state.customRelays.length
  }
}

function offsetDistance(a: number, b: number): number {
  const diff = Math.abs(a - b)
  return Math.min(diff, 24 - diff)
}

function nearestRelays(relays: RelayEntry[]): RelayEntry[] {
  const local = -new Date().getTimezoneOffset() / 60
  const tagged = relays.filter((r) => r.utcOffset !== null)
  if (tagged.length === 0) return relays

  const best = Math.min(...tagged.map((r) => offsetDistance(r.utcOffset!, local)))
  return tagged.filter((r) => offsetDistance(r.utcOffset!, local) === best)
}

function nearestKeys(relays: RelayEntry[]): Uint8Array[] {
  if (relays.length === 0) return []
  return nearestRelays(relays).map((r) => r.key)
}

function isAvailable(relay: RelayEntry): boolean {
  const until = state.busyUntil.get(b4a.toString(relay.key, 'hex'))
  return until === undefined || until <= Date.now()
}

function officialKeys(): Uint8Array[] {
  return nearestKeys(state.relays.filter(isAvailable))
}

function usableRelayKeys(): Uint8Array[] {
  if (state.customConfigured) {
    const custom = nearestKeys(state.customRelays.filter(isAvailable))
    return state.customFallback ? [...custom, ...officialKeys()] : custom
  }

  return officialKeys()
}

export function markRelayBusy(key: Uint8Array): void {
  state.busyUntil.set(b4a.toString(key, 'hex'), Date.now() + BUSY_TTL_MS)
}

function configuredRelays(): RelayEntry[] {
  if (!state.customConfigured) return state.relays
  return state.customFallback ? [...state.customRelays, ...state.relays] : state.customRelays
}

export function allRelaysBusy(): boolean {
  const relays = configuredRelays()
  return state.enabled && relays.length > 0 && !relays.some(isAvailable)
}

export function isRelayKey(key: Uint8Array): boolean {
  return [...state.relays, ...state.customRelays].some((relay) => b4a.equals(relay.key, key))
}

function isRandomizedNat(swarm: unknown): boolean {
  return (swarm as { dht?: { randomized?: boolean } } | undefined)?.dht?.randomized === true
}

export function wantsRelay(force: boolean, swarm?: unknown): boolean {
  return state.enabled && (force || isRandomizedNat(swarm))
}

export function relayThrough(force: boolean, swarm?: unknown): Uint8Array[] | null {
  if (!wantsRelay(force, swarm)) return null

  const keys = usableRelayKeys()
  return keys.length > 0 ? keys : null
}

function hostIn(relays: RelayEntry[], host: string | null | undefined): boolean {
  if (!host) return false
  const wanted = bareHost(host)
  return relays.some((r) => r.host === wanted)
}

export function isRelayHost(host: string | null | undefined): boolean {
  return hostIn([...state.relays, ...state.customRelays], host)
}

export function isOfficialRelayHost(host: string | null | undefined): boolean {
  return hostIn(state.relays, host)
}

export function firstCustomRelayKey(): Uint8Array | null {
  return nearestKeys(state.customRelays)[0] ?? null
}
