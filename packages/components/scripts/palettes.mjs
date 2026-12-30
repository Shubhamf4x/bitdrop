const FIXED = /^color(Success|Warning|Danger|Scrim|Shadow)/
const BASE_HUE = 290

export const PALETTES = {
  ocean: { hue: 245, strength: 0.9 },
  forest: { hue: 165, strength: 0.8 },
  ember: { hue: 40, strength: 0.65 },
  rose: { hue: 0, strength: 0.85 }
}

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

function toOklch(rgb) {
  const [r, g, b] = rgb.map((v) => toLinear(v / 255))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return {
    lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(a, bb),
    hue: (Math.atan2(bb, a) * 180) / Math.PI
  }
}

function toRgb({ lightness, chroma, hue }) {
  const angle = (hue * Math.PI) / 180
  const a = chroma * Math.cos(angle)
  const b = chroma * Math.sin(angle)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ].map(toGamma)
}

function turn(rgb, { hue, strength }) {
  const color = toOklch(rgb)
  color.hue += hue - BASE_HUE
  color.chroma *= strength
  let next = toRgb(color)
  while (next.some((v) => v < -0.0005 || v > 1.0005) && color.chroma > 0.001) {
    color.chroma *= 0.97
    next = toRgb(color)
  }
  return next.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255))
}

function turnValue(value, palette) {
  if (value.startsWith('#')) {
    const rgb = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16))
    return `#${turn(rgb, palette)
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')}`
  }
  const [r, g, b, alpha] = value.match(/[\d.]+/g)
  return `rgba(${turn([r, g, b].map(Number), palette).join(', ')}, ${alpha})`
}

export function createPalette(colors, palette) {
  return Object.fromEntries(
    Object.entries(colors).map(([key, value]) => [
      key,
      FIXED.test(key) ? value : turnValue(value, palette)
    ])
  )
}
