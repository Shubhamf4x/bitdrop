import { create } from 'zustand'
import { MAX_GROUPS } from '@bitdrop/core'

export const PLUS_NAME = 'Bitdrop Plus'
export const FREE_GROUPS = 3

export interface PlusUpdate {
  owned?: boolean
  pending?: boolean
  offered?: boolean
  price?: string | null
  cancelled?: boolean
  failed?: boolean
}

export interface SavedPlus {
  owned: boolean
  offered: boolean
}

export interface PlusPort {
  read(): Promise<PlusUpdate>
  buy(): Promise<void>
  onChanged(listener: (update: PlusUpdate) => void): () => void
  load(): SavedPlus
  save(saved: SavedPlus): void
}

export interface PlusState extends SavedPlus {
  pending: boolean
  price: string | null
  busy: boolean
  failed: boolean
}

const initialState: PlusState = {
  owned: false,
  offered: false,
  pending: false,
  price: null,
  busy: false,
  failed: false
}

export const plusStore = create<PlusState>()(() => initialState)
export const usePlusStore = plusStore

let port: PlusPort | null = null
let changes = 0

function apply(update: PlusUpdate): void {
  const before = plusStore.getState()
  const next: PlusState = {
    owned: update.owned ?? before.owned,
    offered: update.offered ?? before.offered,
    pending: update.pending ?? before.pending,
    price: update.price === undefined ? before.price : update.price,
    busy: false,
    failed: update.failed === true
  }
  plusStore.setState(next)
  if (next.owned !== before.owned || next.offered !== before.offered) {
    port?.save({ owned: next.owned, offered: next.offered })
  }
}

export function startPlus(plusPort: PlusPort): () => void {
  port = plusPort
  plusStore.setState({ ...initialState, ...plusPort.load() })
  const stop = plusPort.onChanged((update) => {
    changes += 1
    apply(update)
  })
  void refreshPlus()
  return () => {
    stop()
    port = null
    plusStore.setState(initialState)
  }
}

export async function refreshPlus(): Promise<void> {
  if (!port) return
  plusStore.setState({ busy: true, failed: false })
  const seen = changes
  const update: PlusUpdate = await port.read().catch(() => ({ failed: true }))
  if (seen === changes) apply(update)
  else apply({ offered: update.offered, price: update.price })
}

export async function buyPlus(): Promise<void> {
  if (!port || plusStore.getState().busy) return
  plusStore.setState({ busy: true, failed: false })
  try {
    await port.buy()
  } catch {
    apply({ failed: true })
  }
}

export function groupLimit({ owned, offered }: SavedPlus): number {
  return owned || !offered ? MAX_GROUPS : FREE_GROUPS
}
