import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { APP_FONT_FAMILY } from './fonts'
import { rawTokens } from './tokens.raw'
import tokenSource from './tokens.json'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const fontFaces = read('../../../../apps/desktop/src/renderer/fonts.css')

describe('app font', () => {
  it('puts the bundled font first and falls back to the fonts of the device', () => {
    for (const stack of [
      rawTokens.fontFamily.fontFamilySans,
      rawTokens.fontFamily.fontFamilyDisplay
    ]) {
      expect(stack.startsWith(`"${APP_FONT_FAMILY}"`)).toBe(true)
      expect(stack).toContain('system-ui')
    }
    expect(rawTokens.fontFamily.fontFamilyMono).toContain('monospace')
  })

  it('names one plain family for React Native', () => {
    for (const stack of Object.values(tokenSource.fontFamilyNative)) {
      expect(stack.fontFamilySans).toBe(APP_FONT_FAMILY)
      expect(stack.fontFamilyDisplay).toBe(APP_FONT_FAMILY)
      for (const fontFamily of Object.values(stack)) expect(fontFamily).not.toMatch(/[,"]/)
    }
  })

  it('declares only font files that exist', () => {
    const files = [...fontFaces.matchAll(/assets\/fonts\/([\w-]+\.ttf)/g)].map((match) => match[1])
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect(existsSync(new URL(`../../../../assets/fonts/${file}`, import.meta.url))).toBe(true)
    }
    for (const [, family] of fontFaces.matchAll(/font-family: '([^']+)'/g)) {
      expect(family).toBe(APP_FONT_FAMILY)
    }
  })

  it('keeps mobile Metro pointed at component source so Android Input is selectable', () => {
    const metroSource = read('../../../../apps/mobile/metro.config.js')
    expect(metroSource).toContain("'@bitdrop/components'")
    expect(metroSource).toContain('packages/components/src/index.ts')
    expect(metroSource).toContain('resolveRequest')
  })
})
