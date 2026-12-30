import { describe, expect, it } from 'vitest'
import { getTransferStats, summarizeSend } from './summary'

const t = (key: string) => key

describe('summarizeSend', () => {
  it('returns nothing before any receiver starts', () => {
    expect(summarizeSend({}, {}, 0, 500)).toBeNull()
  })

  it('adds up every receiver and waits for the slowest one', () => {
    const summary = summarizeSend(
      {
        a: { bytesTransferred: 50, totalBytes: 100 },
        b: { bytesTransferred: 10, totalBytes: 100 }
      },
      { a: { bytesPerSecond: 10, etaSeconds: 5 }, b: { bytesPerSecond: 3, etaSeconds: 30 } },
      0,
      100
    )
    expect(summary).toMatchObject({
      bytesTransferred: 60,
      totalBytes: 200,
      percent: 30,
      rate: { bytesPerSecond: 13, etaSeconds: 30 },
      active: true,
      complete: false
    })
  })

  it('is complete only when no receiver is still downloading', () => {
    expect(summarizeSend({}, {}, 2, 100)).toMatchObject({ percent: 100, complete: true })
    const running = { a: { bytesTransferred: 1, totalBytes: 100 } }
    expect(summarizeSend(running, {}, 1, 100)?.complete).toBe(false)
  })
})

describe('getTransferStats', () => {
  const running = {
    bytesTransferred: 1024,
    totalBytes: 2048,
    percent: 50,
    rate: {},
    active: true,
    complete: false
  }

  it('shows a dash instead of inventing a speed or time that is not known yet', () => {
    const stats = getTransferStats(t, running)
    expect(stats.find((s) => s.key === 'speed')?.value).toBe('—')
    expect(stats.find((s) => s.key === 'remaining')?.value).toBe('—')
  })

  it('leaves out speed and time when nothing is moving', () => {
    const keys = getTransferStats(t, { ...running, active: false }, { completed: 1, total: 3 })
    expect(keys.map((s) => s.key)).toEqual(['transferred', 'files'])
  })
})
