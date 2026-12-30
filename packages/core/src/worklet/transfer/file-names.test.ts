import { describe, expect, it } from 'vitest'
import { cleanRelativePath } from './file-names'

describe('cleanRelativePath', () => {
  it.each([
    ['Photos/2024/img.png', 'Photos/2024/img.png'],
    ['report.txt:hidden.exe', 'report.txt_hidden.exe'],
    ['Docs/CON', 'Docs/_CON'],
    ['photo\u202egpj.exe', 'photogpj.exe'],
    ['a\\b.txt', 'a/b.txt'],
    ['x/setup.exe. ', 'x/setup.exe'],
    ['a/../b.txt', 'a/file/b.txt']
  ])('turns %j into %j', (input, output) => {
    expect(cleanRelativePath(input)).toBe(output)
  })
})
