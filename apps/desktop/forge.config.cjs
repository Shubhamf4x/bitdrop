const fs = require('fs')
const path = require('path')
const pkg = require('./package.json')
const { FuseV1Options, FuseVersion, flipFuses } = require('@electron/fuses')
const appName = pkg.productName ?? pkg.name

const KEPT_ELECTRON_LOCALES = new Set(
  [
    'de',
    'en-GB',
    'en-US',
    'es',
    'es-419',
    'fr',
    'it',
    'ja',
    'ko',
    'pt-BR',
    'ru',
    'zh-CN',
    'zh-TW'
  ].map((code) => `${code}.pak`)
)
const WEBGPU_ONLY_LIBRARIES = ['dxcompiler.dll', 'dxil.dll']
const DEVELOPMENT_FILES =
  /(\.(md|markdown|map|ts|mts|cts|c|cc|h|hpp|cmake|gypi?|yml|yaml)|CMakeLists\.txt)$/i
const DEVELOPMENT_FOLDERS = new Set([
  'test',
  'tests',
  'example',
  'examples',
  '.github',
  '.cache',
  '.vite-temp'
])

async function pruneElectronFiles(outputPath, platform) {
  if (platform !== 'win32') return
  const localesDir = path.join(outputPath, 'locales')
  for (const file of await fs.promises.readdir(localesDir)) {
    if (!KEPT_ELECTRON_LOCALES.has(file)) await fs.promises.rm(path.join(localesDir, file))
  }
  for (const file of WEBGPU_ONLY_LIBRARIES) {
    await fs.promises.rm(path.join(outputPath, file), { force: true })
  }
}

async function pruneDevelopmentFiles(dir) {
  for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (DEVELOPMENT_FOLDERS.has(entry.name)) {
        await fs.promises.rm(full, { recursive: true, force: true })
      } else {
        await pruneDevelopmentFiles(full)
      }
    } else if (DEVELOPMENT_FILES.test(entry.name) && !/^(licen[cs]e|notice)/i.test(entry.name)) {
      await fs.promises.rm(full)
    }
  }
}

async function lockFuses(outputPath, platform) {
  const binary = {
    win32: `${appName}.exe`,
    darwin: `${appName}.app`,
    linux: appName
  }[platform]
  await flipFuses(path.join(outputPath, binary), {
    version: FuseVersion.V1,
    resetAdHocDarwinSignature: platform === 'darwin',
    [FuseV1Options.RunAsNode]: false,
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false
  })
}

async function prunePrebuilds(outputPath, platform, arch) {
  let appRoot
  if (platform === 'darwin') {
    let entries = []
    try {
      entries = await fs.promises.readdir(outputPath, { withFileTypes: true })
    } catch {}
    const appEntry = entries.find((e) => e.isDirectory() && e.name.endsWith('.app'))
    if (!appEntry) {
      console.warn(`prunePrebuilds: no .app found in ${outputPath}`)
      return
    }
    appRoot = path.join(outputPath, appEntry.name, 'Contents', 'Resources', 'app')
  } else {
    appRoot = path.join(outputPath, 'resources', 'app')
  }

  if (!fs.existsSync(path.join(appRoot, 'node_modules'))) {
    console.warn(`prunePrebuilds: node_modules not found at ${appRoot}`)
    return
  }

  const target = `${platform}-${arch}`
  const stats = { kept: 0, removed: 0, bytes: 0 }
  await pruneTree(appRoot, target, stats)

  const mb = (stats.bytes / (1024 * 1024)).toFixed(1)
  console.log(
    `prunePrebuilds: pruned ${stats.removed} dirs, kept ${stats.kept} matching '${target}'/-universal, freed ~${mb} MB`
  )
}

async function pruneTree(base, target, stats) {
  await pruneOneLevel(path.join(base, 'prebuilds'), target, stats)
  let entries = []
  try {
    entries = await fs.promises.readdir(path.join(base, 'node_modules'), { withFileTypes: true })
  } catch {}
  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory()) return
      const full = path.join(base, 'node_modules', entry.name)
      if (entry.name.startsWith('@')) {
        let subs = []
        try {
          subs = await fs.promises.readdir(full, { withFileTypes: true })
        } catch {}
        await Promise.all(
          subs.map((sub) =>
            sub.isDirectory() ? pruneTree(path.join(full, sub.name), target, stats) : null
          )
        )
      } else {
        await pruneTree(full, target, stats)
      }
    })
  )
}

async function pruneOneLevel(dir, target, stats) {
  let entries = []
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true })
  } catch {}
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (entry.name === target || entry.name.endsWith('-universal')) {
      stats.kept++
      continue
    }
    const full = path.join(dir, entry.name)
    stats.bytes += await dirSize(full)
    await fs.promises.rm(full, { recursive: true, force: true })
    stats.removed++
  }
}

async function dirSize(dir) {
  let total = 0
  const stack = [dir]
  while (stack.length) {
    const d = stack.pop()
    let entries = []
    try {
      entries = await fs.promises.readdir(d, { withFileTypes: true })
    } catch {}
    for (const e of entries) {
      const full = path.join(d, e.name)
      try {
        if (e.isDirectory()) stack.push(full)
        else {
          const s = await fs.promises.stat(full)
          total += (s.blocks ?? 0) * 512 || s.size
        }
      } catch {}
    }
  }
  return total
}

let packagerConfig = {
  icon: path.join(__dirname, 'build/icon'),
  protocols: [{ name: appName, schemes: ['bitdrop'] }],
  extendInfo: {
    CFBundleDocumentTypes: [
      {
        CFBundleTypeName: 'All files',
        CFBundleTypeRole: 'Viewer',
        LSHandlerRank: 'Alternate',
        LSItemContentTypes: ['public.item']
      }
    ]
  },
  derefSymlinks: true,
  ignore: [
    /(^|\/)node_modules\/react-native[^/]*(\/|$)/,
    /(^|\/)node_modules\/@react-native(\/|$)/,
    /(^|\/)node_modules\/@expo(\/|$)/,
    /(^|\/)node_modules\/expo-[^/]+(\/|$)/,
    /(^|\/)node_modules\/@babel(\/|$)/,
    /(^|\/)node_modules\/@types(\/|$)/,
    /(^|\/)node_modules\/@stylexjs(\/|$)/,
    /(^|\/)node_modules\/@jridgewell(\/|$)/,
    /(^|\/)node_modules\/caniuse-lite(\/|$)/,
    /(^|\/)node_modules\/acorn(\/|$)/,
    /(^|\/)node_modules\/fast-glob(\/|$)/,
    /(^|\/)node_modules\/@nodelib(\/|$)/,
    /(^|\/)node_modules\/baseline-browser-mapping(\/|$)/,
    /(^|\/)node_modules\/lucide-react(\/|$)/,
    /(^|\/)node_modules\/react-dom(\/|$)/,
    /(^|\/)node_modules\/react-strict-dom(\/|$)/,
    /(^|\/)node_modules\/@bitdrop\/(domain|locales)(\/|$)/,
    /(^|\/)node_modules\/@bitdrop\/components\/(?!package\.json|dist($|\/theme(\/|$)))/,
    /^\/src(\/|$)/,
    /^\/scripts(\/|$)/,
    /^\/e2e($|\/)/,
    /^\/docs($|\/)/,
    /^\/babel\.config\.cjs$/,
    /^\/postcss\.config\.mjs$/,
    /^\/vite\.config\.ts$/,
    /^\/tsconfig\.json$/,
    /^\/CHANGELOG\.md$/,
    /^\/README\.md$/,
    /^\/forge\.config\.cjs$/
  ]
}

if (process.env.MAC_CODESIGN_IDENTITY) {
  packagerConfig = {
    ...packagerConfig,
    osxSign: {
      identity: process.env.MAC_CODESIGN_IDENTITY
    },
    osxNotarize: {
      appleId: process.env.APPLE_ID,
      appleIdPassword: process.env.APPLE_PASSWORD,
      teamId: process.env.APPLE_TEAM_ID
    }
  }
}

module.exports = {
  packagerConfig,

  makers: [
    {
      name: '@electron-forge/maker-dmg',
      platforms: ['darwin'],
      config: {}
    },
    {
      name: '@electron-forge/maker-squirrel',
      platforms: ['win32'],
      config: {
        name: appName,
        authors: pkg.author || appName,
        description: pkg.description || appName,
        ...(process.env.WINDOWS_CERTIFICATE_FILE
          ? {
              certificateFile: process.env.WINDOWS_CERTIFICATE_FILE,
              certificatePassword: process.env.WINDOWS_CERTIFICATE_PASSWORD
            }
          : {})
      }
    },
    {
      name: '@electron-forge/maker-zip',
      platforms: ['win32'],
      config: {}
    }
  ],

  hooks: {
    prePackage: async () => {
      const rootNM = path.join(__dirname, '..', '..', 'node_modules')
      const localNM = path.join(__dirname, 'node_modules')
      const created = []
      for (const entry of fs.readdirSync(rootNM)) {
        const localPath = path.join(localNM, entry)
        if (!fs.existsSync(localPath)) {
          fs.symlinkSync(path.join(rootNM, entry), localPath)
          created.push(localPath)
        }
      }
      global.__forgeSymlinks = created
    },
    postPackage: async (_config, { platform, arch, outputPaths }) => {
      for (const p of global.__forgeSymlinks ?? []) {
        try {
          fs.unlinkSync(p)
        } catch {}
      }
      for (const outputPath of outputPaths) {
        await prunePrebuilds(outputPath, platform, arch)
        await pruneElectronFiles(outputPath, platform)
        if (platform === 'win32') {
          await pruneDevelopmentFiles(path.join(outputPath, 'resources', 'app', 'node_modules'))
        }
        await lockFuses(outputPath, platform)
      }
    },
    preMake: async () => {
      fs.rmSync(path.join(__dirname, 'out', 'make'), { recursive: true, force: true })
    }
  },

  plugins: []
}
