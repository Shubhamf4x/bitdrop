import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const desktopPackageJson = JSON.parse(
  readFileSync(new URL('../../../apps/desktop/package.json', import.meta.url), 'utf8')
) as {
  scripts: Record<string, string>
}
const selectSource = readFileSync(
  new URL('../../../apps/desktop/src/renderer/components/Select/Select.tsx', import.meta.url),
  'utf8'
)
const desktopIndexCssSource = readFileSync(
  new URL('../../../apps/desktop/src/renderer/index.css', import.meta.url),
  'utf8'
)

describe('desktop Select implementation', () => {
  it('uses an app-controlled listbox instead of the native select popup', () => {
    expect(selectSource).not.toContain('<select')
    expect(selectSource).toContain("role='listbox'")
    expect(selectSource).toContain("role='option'")
  })

  it('forces plain form controls to inherit the app font', () => {
    expect(desktopIndexCssSource).toMatch(
      /button,\s*\n\s*input,\s*\n\s*select,\s*\n\s*textarea\s*\{\s*\n\s*font-family: inherit;\s*\n\s*\}/
    )
  })

  it('keeps the desktop build script portable across Windows and Unix shells', () => {
    expect(desktopPackageJson.scripts.build).not.toMatch(/\bcp\b/)
    expect(desktopPackageJson.scripts.build).toContain('node scripts/copy-preload.cjs')

    const copyScript = readFileSync(
      new URL('../../../apps/desktop/scripts/copy-preload.cjs', import.meta.url),
      'utf8'
    )
    expect(copyScript).toContain('copyFileSync')
    expect(copyScript).toContain('mkdirSync')
  })
})
