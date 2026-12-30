import { paletteThemes } from './themes/palettes'

export const DEFAULT_PALETTE = 'violet'

type PlusPaletteName = keyof typeof paletteThemes
export type PaletteName = typeof DEFAULT_PALETTE | PlusPaletteName

const PLUS_PALETTES = Object.keys(paletteThemes) as PlusPaletteName[]

export const PALETTE_NAMES: PaletteName[] = [DEFAULT_PALETTE, ...PLUS_PALETTES]

export function normalizePalette(value: string | null | undefined): PaletteName {
  return PALETTE_NAMES.find((name) => name === value) ?? DEFAULT_PALETTE
}
