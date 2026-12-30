import { describe, expect, it } from 'vitest'
import { WAVE_HEIGHT, waterOffset, wavePath } from './wave'

describe('liquid progress', () => {
  it('is empty at zero and covers the whole circle at one hundred', () => {
    expect(waterOffset(100, 0)).toBe(100)
    expect(waterOffset(100, 100)).toBe(-WAVE_HEIGHT)
  })

  it('rises with progress and clamps values outside the range', () => {
    expect(waterOffset(100, 60)).toBeLessThan(waterOffset(100, 40))
    expect(waterOffset(100, 140)).toBe(waterOffset(100, 100))
    expect(waterOffset(100, -5)).toBe(waterOffset(100, 0))
  })

  it('draws a wave twice as wide as the circle so it loops without a seam', () => {
    const steps = wavePath(80).match(/[qt]/g) ?? []
    expect(steps).toHaveLength(8)
    expect(steps.length * 20).toBe(160)
  })
})
