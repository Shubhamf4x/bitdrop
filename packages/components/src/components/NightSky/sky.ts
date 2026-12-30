interface Star {
  x: number
  y: number
  r: number
  alpha: number
}

export interface Sky {
  stars: Star[]
  twinkles: Star[]
  blobs: string[]
}

export const TWINKLE_DURATION_MS = 3800

const STAR_AREA = 2700
const MIN_STARS = 40
const MAX_STARS = 320
const TWINKLE_COUNT = 11
const CLUSTER_SHARE = 0.45
const HEADER_DIM = 0.5

function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function scale(path: string, width: number, height: number) {
  let isX = true
  return path.replace(/-?\d*\.?\d+/g, (value) => {
    const size = isX ? width : height
    isX = !isX
    return String(Math.round(Number(value) * size * 10) / 10)
  })
}

const BLOBS = [
  'M0 0L.4 0C.42 .09 .37 .15 .32 .21C.29 .29 .21 .34 0 .33Z',
  'M.93 0C.87 .08 .86 .17 .78 .25C.7 .33 .57 .34 .47 .42C.37 .5 .35 .58 .2 .61C.11 .63 .05 .63 0 .66L0 1L1 1L1 0Z'
]

export function createSky(width: number, height: number): Sky {
  const random = createRandom(7)
  const isTall = height > width
  const count = Math.max(MIN_STARS, Math.min(MAX_STARS, Math.round((width * height) / STAR_AREA)))
  const spread = () => (random() + random() + random()) / 1.5 - 1

  const scattered = () => ({ x: random(), y: random() })
  const clustered = () => {
    const along = random()
    const x = 0.96 - 0.3 * along + spread() * 0.24
    const y = 0.2 + 0.42 * along + spread() * 0.16
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : scattered()
  }
  const behindHeader = (x: number, y: number) => y < 0.3 && x > 0.05 && x < 0.95

  const small = (): Star => {
    const { x, y } = random() < CLUSTER_SHARE ? clustered() : scattered()
    const size = random()
    const alpha = 0.35 + random() * 0.55
    return {
      x: Math.round(x * width),
      y: Math.round(y * height),
      r: 0.8 + size * size,
      alpha: isTall && behindHeader(x, y) ? alpha * HEADER_DIM : alpha
    }
  }
  const bright = (): Star => {
    let { x, y } = scattered()
    while (behindHeader(x, y)) ({ x, y } = scattered())
    return {
      x: Math.round(x * width),
      y: Math.round(y * height),
      r: 1.5 + random() * 1.1,
      alpha: 0.95
    }
  }

  return {
    stars: Array.from({ length: count }, small),
    twinkles: Array.from({ length: TWINKLE_COUNT }, bright),
    blobs: BLOBS.map((path) => scale(path, width, height))
  }
}
