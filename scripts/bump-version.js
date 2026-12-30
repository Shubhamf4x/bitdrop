#!/usr/bin/env node
import { execSync } from 'child_process'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const version = process.argv[2]

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage: node scripts/bump-version.js <version>  (e.g. 0.2.0)')
  process.exit(1)
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const packages = [
  'package.json',
  'apps/desktop/package.json',
  'apps/mobile/package.json',
  'packages/core/package.json',
  'packages/locales/package.json',
  'packages/domain/package.json',
  'packages/components/package.json',
  'packages/drive/package.json'
]

const internalPackages = [
  '@bitdrop/core',
  '@bitdrop/locales',
  '@bitdrop/domain',
  '@bitdrop/components',
  '@bitdrop/drive'
]

for (const rel of packages) {
  const path = resolve(root, rel)
  const pkg = JSON.parse(readFileSync(path, 'utf8'))

  pkg.version = version

  for (const dep of ['dependencies', 'devDependencies', 'peerDependencies']) {
    if (!pkg[dep]) continue
    for (const name of internalPackages) {
      if (pkg[dep][name]) pkg[dep][name] = version
    }
  }

  writeFileSync(path, JSON.stringify(pkg, null, 2) + '\n')
  console.log(`bumped ${rel}`)
}

const appJsonPath = resolve(root, 'apps/mobile/app.json')
const appJson = JSON.parse(readFileSync(appJsonPath, 'utf8'))
appJson.expo.version = version
const [major, minor, patch] = version.split('.').map(Number)
const versionCode = major * 1000000 + minor * 1000 + patch
appJson.expo.android.versionCode = versionCode
writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n')
console.log('bumped apps/mobile/app.json')

const gradlePath = resolve(root, 'apps/mobile/android/app/build.gradle')
if (existsSync(gradlePath)) {
  const gradle = readFileSync(gradlePath, 'utf8')
    .replace(/versionCode \d+/, `versionCode ${versionCode}`)
    .replace(/versionName "[^"]*"/, `versionName "${version}"`)
  writeFileSync(gradlePath, gradle)
  console.log('bumped apps/mobile/android/app/build.gradle')
}

const rewritten = [...packages.filter((rel) => rel !== 'package.json'), 'apps/mobile/app.json']
execSync(`npx prettier --write ${rewritten.join(' ')}`, { cwd: root, stdio: 'inherit' })

console.log('updating package-lock.json…')
execSync('npm install --package-lock-only --no-audit --no-fund --prefer-offline', {
  cwd: root,
  stdio: 'inherit'
})

const releaseNotesPath = resolve(root, 'packages/domain/src/whatsNew/releaseNotes.ts')
if (!readFileSync(releaseNotesPath, 'utf8').includes(`version: '${version}'`)) {
  console.warn(
    `\nwarning: no What's New entry for ${version} — add one in packages/domain/src/whatsNew/releaseNotes.ts or the update ships silently`
  )
}

console.log(`\nversion → ${version}`)
