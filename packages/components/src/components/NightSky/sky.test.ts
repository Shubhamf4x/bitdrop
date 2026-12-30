import { describe, expect, it } from 'vitest'
import { createSky } from './sky'

describe('night sky', () => {
  it('draws the same sky every time so it never jumps between screens', () => {
    expect(createSky(400, 800)).toEqual(createSky(400, 800))
  })

  it('keeps every star inside the screen', () => {
    const { stars, twinkles } = createSky(360, 720)
    for (const star of [...stars, ...twinkles]) {
      expect(star.x).toBeGreaterThanOrEqual(0)
      expect(star.x).toBeLessThanOrEqual(360)
      expect(star.y).toBeGreaterThanOrEqual(0)
      expect(star.y).toBeLessThanOrEqual(720)
    }
  })

  it('stretches the soft shapes to the full width and height', () => {
    const { blobs } = createSky(200, 100)
    expect(blobs[1].startsWith('M186 0')).toBe(true)
    expect(blobs[1].endsWith('L200 100L200 0Z')).toBe(true)
  })

  it('limits the number of stars on very large windows', () => {
    expect(createSky(4000, 3000).stars).toHaveLength(320)
  })

  it('keeps bright stars away from the title on phones and computers', () => {
    for (const star of createSky(400, 800).twinkles) {
      expect(star.y < 240 && star.x > 40 && star.x < 360).toBe(false)
    }
    for (const star of createSky(1440, 900).twinkles) {
      expect(star.y < 270 && star.x > 72 && star.x < 1368).toBe(false)
    }
  })
})
