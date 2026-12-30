export const WAVE_LAYERS = [
  { durationMs: 5200, opacity: 0.28, reverse: true },
  { durationMs: 3600, opacity: 0.5, reverse: false }
] as const

export const WAVE_HEIGHT = 10
export const RING_WIDTH = 5

export function wavePath(size: number): string {
  const step = size / 4
  const mid = WAVE_HEIGHT / 2
  let path = `M0 ${mid}`
  for (let i = 0; i < 4; i += 1) {
    path += `q${step / 2} ${-mid} ${step} 0t${step} 0`
  }
  return `${path}V${size + WAVE_HEIGHT}H0Z`
}

export function waterOffset(size: number, percent: number): number {
  const level = Math.max(0, Math.min(100, percent)) / 100
  if (level <= 0) return size
  if (level >= 1) return -WAVE_HEIGHT
  return size - size * level - WAVE_HEIGHT / 2
}
