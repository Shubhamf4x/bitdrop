import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hasRoomFor } from './fs-utils'
import { PartialStore } from './partial-store'
import { writeWebMark } from './web-mark'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bitdrop-partials-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const partial = (finalPath: string) => ({
  finalPath,
  bits: new Uint8Array([7]),
  received: 3,
  overwrite: false
})

describe('PartialStore', () => {
  it('remembers an unfinished download after a restart', async () => {
    const target = join(dir, 'a.bin')
    await writeFile(`${target}.bitdrop-part`, 'x')
    await new PartialStore(join(dir, 'downloads.json')).put('f1', partial(target))

    const reopened = new PartialStore(join(dir, 'downloads.json'))
    expect(await reopened.get('f1')).toMatchObject({ finalPath: target, bits: '07', received: 3 })
    await reopened.remove('f1')
    expect(await new PartialStore(join(dir, 'downloads.json')).get('f1')).toBeNull()
  })

  it('deletes leftovers after a week and survives a damaged list', async () => {
    const target = join(dir, 'old.bin')
    const list = join(dir, 'downloads.json')
    await writeFile(`${target}.bitdrop-part`, 'x')
    await writeFile(list, JSON.stringify({ f1: { ...partial(target), bits: '07', savedAt: 1 } }))
    expect(await new PartialStore(list).get('f1')).toBeNull()
    expect(existsSync(`${target}.bitdrop-part`)).toBe(false)

    await writeFile(list, '{broken')
    expect(await new PartialStore(list).get('f1')).toBeNull()
  })
})

describe('saving received files', () => {
  it('knows when a file does not fit', async () => {
    const target = join(dir, 'missing', 'folder', 'a.bin')
    expect(await hasRoomFor(target, 1)).toBe(true)
    expect(await hasRoomFor(target, 2 ** 60)).toBe(false)
  })

  it.runIf(process.platform === 'win32')('marks files as coming from the internet', async () => {
    const target = join(dir, 'setup.exe')
    await writeFile(target, 'x')
    await writeWebMark(target)
    expect(readFileSync(`${target}:Zone.Identifier`, 'utf8')).toContain('ZoneId=3')
    expect(readFileSync(target, 'utf8')).toBe('x')
  })
})
