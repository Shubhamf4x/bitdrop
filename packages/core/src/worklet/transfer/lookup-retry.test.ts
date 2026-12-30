import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LookupRetry, lookupRetryDelay } from './lookup-retry'

describe('LookupRetry', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('looks again until a peer connects', async () => {
    let connected = false
    const lookup = vi.fn(async () => {})
    const retry = new LookupRetry(lookup, () => connected)
    retry.start()
    await vi.advanceTimersByTimeAsync(15_000)
    expect(lookup).toHaveBeenCalledTimes(3)
    connected = true
    await vi.advanceTimersByTimeAsync(60_000)
    expect(lookup).toHaveBeenCalledTimes(3)
    connected = false
    await vi.advanceTimersByTimeAsync(5_000)
    expect(lookup).toHaveBeenCalledTimes(4)
    retry.stop()
  })

  it('keeps going after a failed lookup and stops when told to', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const lookup = vi.fn(async () => {
      throw new Error('offline')
    })
    const retry = new LookupRetry(lookup, () => false)
    retry.start()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(lookup).toHaveBeenCalledTimes(2)
    retry.stop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(lookup).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('slows down when nobody joins for a while', () => {
    expect(lookupRetryDelay(0)).toBe(5_000)
    expect(lookupRetryDelay(24)).toBe(60_000)
  })
})
