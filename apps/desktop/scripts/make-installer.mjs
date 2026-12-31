#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolve(desktop, '../..')
const { version } = JSON.parse(readFileSync(join(desktop, 'package.json'), 'utf8'))
const source = join(desktop, 'out/Bitdrop-win32-x64')

function fail(message) {
  console.error(message)
  process.exit(1)
}

const compiler = [
  process.env.INNO_SETUP,
  join(process.env.LOCALAPPDATA ?? '', 'Programs/Inno Setup 6/ISCC.exe'),
  join(process.env['ProgramFiles(x86)'] ?? '', 'Inno Setup 6/ISCC.exe')
].find((path) => path && existsSync(path))

if (!compiler) fail('Inno Setup 6.7 or newer is needed to build the Windows installer')
if (!existsSync(join(source, 'Bitdrop.exe'))) fail(`Missing ${source}, package the app first`)

const packaged = JSON.parse(readFileSync(join(source, 'resources/app/package.json'), 'utf8'))
if (packaged.version !== version) {
  fail(`The packaged app is ${packaged.version}, expected ${version}`)
}

const { status, error } = spawnSync(
  compiler,
  [
    '/Qp',
    `/DAppVersion=${version}`,
    `/DSourceDir=${source}`,
    `/DRoot=${root}`,
    `/DOutputDir=${join(desktop, 'out/make/installer')}`,
    join(desktop, 'installer/bitdrop.iss')
  ],
  { stdio: 'inherit' }
)
if (error) fail(error.message)
process.exit(status ?? 1)
