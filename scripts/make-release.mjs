#!/usr/bin/env node
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(join(root, 'apps/desktop/package.json'), 'utf8'))
const squirrel = join(root, 'apps/desktop/out/make/squirrel.windows/x64')
const installer = join(root, 'apps/desktop/out/make/installer/Bitdrop-Setup.exe')
const apk = join(root, 'apps/mobile/android/app/build/outputs/apk/release')
const out = join(root, 'out', `release-v${version}`)
const nupkg = `Bitdrop-${version}-full.nupkg`

function fail(message) {
  console.error(message)
  process.exit(1)
}

function requireFile(path) {
  if (!existsSync(path)) fail(`Missing ${path} — build version ${version} first`)
  return path
}

async function sha256(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

const releases = readFileSync(requireFile(join(squirrel, 'RELEASES')), 'utf8')
if (!releases.includes(nupkg)) fail(`RELEASES does not list ${nupkg}`)

const metadata = JSON.parse(readFileSync(requireFile(join(apk, 'output-metadata.json')), 'utf8'))
const apkVersion = metadata.elements[0].versionName
const windowsOnly = process.argv.includes('--windows-only')
if (!windowsOnly && apkVersion !== version) {
  fail(`The APK is ${apkVersion}, expected ${version}`)
}

const files = {
  'Bitdrop.apk': join(apk, metadata.elements[0].outputFile),
  'Bitdrop-Setup.exe': installer,
  [nupkg]: join(squirrel, nupkg),
  RELEASES: join(squirrel, 'RELEASES')
}
Object.values(files).forEach(requireFile)

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const [name, source] of Object.entries(files)) copyFileSync(source, join(out, name))

async function describe(file, version) {
  const path = join(out, file)
  return { version, file, size: statSync(path).size, sha256: await sha256(path) }
}

const [android, windows] = await Promise.all([
  describe('Bitdrop.apk', apkVersion),
  describe('Bitdrop-Setup.exe', version)
])
writeFileSync(join(out, 'latest.json'), JSON.stringify({ android, windows }, null, 2) + '\n')

console.log(`Release v${version} is ready in ${out}`)
