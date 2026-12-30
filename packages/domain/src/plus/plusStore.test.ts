import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_GROUPS } from '@bitdrop/core'
import {
  buyPlus,
  FREE_GROUPS,
  groupLimit,
  plusStore,
  refreshPlus,
  startPlus,
  type PlusPort,
  type PlusUpdate,
  type SavedPlus
} from './plusStore'

let stop = () => {}

function start(
  read: () => Promise<PlusUpdate>,
  saved: SavedPlus = { owned: false, offered: false }
) {
  let notify: (update: PlusUpdate) => void = () => {}
  const port = {
    read,
    buy: vi.fn(async () => {}),
    onChanged: (listener) => {
      notify = listener
      return () => {}
    },
    load: () => saved,
    save: vi.fn()
  } satisfies PlusPort
  stop = startPlus(port)
  return { port, notify: (update: PlusUpdate) => notify(update) }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => stop())

describe('plusStore', () => {
  it('only limits groups where Plus can be bought', () => {
    expect(groupLimit({ owned: false, offered: false })).toBe(MAX_GROUPS)
    expect(groupLimit({ owned: false, offered: true })).toBe(FREE_GROUPS)
    expect(groupLimit({ owned: true, offered: true })).toBe(MAX_GROUPS)
  })

  it('unlocks after a purchase and remembers it', async () => {
    const { port, notify } = start(async () => ({ owned: false, offered: true, price: '$2.99' }))
    await settle()
    expect(plusStore.getState()).toMatchObject({ owned: false, offered: true, price: '$2.99' })

    await buyPlus()
    expect(plusStore.getState().busy).toBe(true)
    notify({ owned: true, pending: false })
    expect(plusStore.getState()).toMatchObject({ owned: true, busy: false })
    expect(port.save).toHaveBeenLastCalledWith({ owned: true, offered: true })
  })

  it('stays locked while a payment is pending or cancelled', async () => {
    const { notify } = start(async () => ({ owned: false, offered: true, price: '$2.99' }))
    await settle()
    notify({ owned: false, pending: true })
    expect(plusStore.getState()).toMatchObject({ owned: false, pending: true })
    notify({ cancelled: true })
    expect(plusStore.getState()).toMatchObject({ owned: false, busy: false, failed: false })
  })

  it('does not let an older answer undo a new purchase', async () => {
    let answer: (update: PlusUpdate) => void = () => {}
    const { notify } = start(() => new Promise((resolve) => (answer = resolve)))
    notify({ owned: true, pending: false })
    answer({ owned: false, pending: false, offered: true, price: '$2.99' })
    await settle()
    expect(plusStore.getState()).toMatchObject({ owned: true, offered: true, price: '$2.99' })
  })

  it('keeps Plus when Google Play cannot be reached', async () => {
    start(
      async () => {
        throw new Error('offline')
      },
      { owned: true, offered: true }
    )
    await settle()
    expect(plusStore.getState()).toMatchObject({ owned: true, failed: true })
  })

  it('ends Plus after a refund', async () => {
    const { port } = start(async () => ({ owned: false, offered: true }), {
      owned: true,
      offered: true
    })
    await settle()
    expect(plusStore.getState().owned).toBe(false)
    expect(port.save).toHaveBeenLastCalledWith({ owned: false, offered: true })
    await refreshPlus()
  })
})
