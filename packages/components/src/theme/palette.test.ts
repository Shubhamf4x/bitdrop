import { describe, expect, it } from 'vitest'
import { darkTheme } from './themes/dark'
import { lightTheme } from './themes/light'
import { paletteThemes } from './themes/palettes'
import { normalizePalette } from './palette'
import type { ThemeColors } from './types'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

const PAIRS: [keyof ThemeColors, keyof ThemeColors][] = [
  ['colorTextPrimary', 'colorBackground'],
  ['colorTextSecondary', 'colorBackgroundSubtle'],
  ['colorTextMuted', 'colorBackgroundSubtle'],
  ['colorTextFaint', 'colorBackground'],
  ['colorOnAccent', 'colorAccent'],
  ['colorDanger', 'colorBackgroundSubtle'],
  ['colorSuccess', 'colorBackgroundSubtle']
]

const cases = Object.entries(paletteThemes).flatMap(([name, theme]) => [
  { name: `${name} dark`, colors: theme.dark.colors, base: darkTheme.colors },
  { name: `${name} light`, colors: theme.light.colors, base: lightTheme.colors }
])

describe('palettes', () => {
  it.each(cases)('$name stays readable', ({ colors, base }) => {
    for (const [text, background] of PAIRS) {
      const needed = Math.min(4.5, contrast(base[text], base[background]))
      expect(
        contrast(colors[text], colors[background]),
        `${text} on ${background}`
      ).toBeGreaterThan(needed * 0.97)
    }
  })

  it('falls back to the default palette', () => {
    expect(normalizePalette('ocean')).toBe('ocean')
    expect(normalizePalette('toString')).toBe('violet')
    expect(normalizePalette(null)).toBe('violet')
  })
})
