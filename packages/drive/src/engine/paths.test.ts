import { describe, expect, it } from 'vitest'
import { firstFreePath } from './paths'

describe('firstFreePath', () => {
  it('never hands back a taken name, even after a thousand copies', async () => {
    const taken = new Set<string>()
    for (let i = 0; i < 1005; i++) {
      const path = await firstFreePath('/downloads/photo.jpg', (candidate) => !taken.has(candidate))
      expect(taken.has(path)).toBe(false)
      taken.add(path)
    }
  })
})
