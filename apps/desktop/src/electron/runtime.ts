import { app, safeStorage, type WebContents } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import PearRuntime from 'pear-runtime'
import {
  API,
  type RendererTransferEvent,
  type TransferMethod,
  type WorkerClient
} from '@bitdrop/core'
import { migrateLegacyStore, writeFileViaTemp } from './store/index.js'
import { isMac, isLinux, isWindows } from 'which-runtime'
import { command, flag, sloppy } from 'paparam'
import { createRequire } from 'module'
import { getAppPath, getWorkerClientPath, getWorkerEntryPath } from './workerPaths.js'
import { RELAY_CONF_PUBKEY_HEX } from './relay-conf-pubkey.gen.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const _require = createRequire(import.meta.url)
const pkgPath = path.join(__dirname, '..', '..', 'package.json')
const pkg = _require(pkgPath)

const { productName, version } = pkg
const PROTOCOL = 'bitdrop'

type Broadcast = (name: string, data: unknown) => void

interface WorkerHandle {
  destroy: () => void
  stdout: {
    on: (event: 'data', cb: (chunk: unknown) => void) => void
    removeListener: (event: 'data', cb: (chunk: unknown) => void) => void
  }
  stderr: {
    on: (event: 'data', cb: (chunk: unknown) => void) => void
    removeListener: (event: 'data', cb: (chunk: unknown) => void) => void
  }
  on: (event: 'error', cb: (err: Error) => void) => void
  once: (event: 'exit', cb: (code: number) => void) => void
}

interface PearRuntimeInstance {
  storage: string
  run: (path: string, args: string[]) => WorkerHandle
}

interface WorkerRuntime {
  worker: WorkerHandle
  client: WorkerClient
  ready: Promise<void>
}

export interface DesktopRuntime {
  readonly metadata: {
    pkg: typeof pkg
    productName: string
    protocol: string
    version: string
  }
  readonly allowMultipleInstances: boolean
  getPear: () => PearRuntimeInstance
  startWorker: () => Promise<boolean>
  invokeWorker: (method: TransferMethod, ...args: unknown[]) => Promise<unknown>
  disconnectWorker: () => boolean
  restartApp: () => void
  forwardDeepLink: (url: string) => void
  takeDeepLinks: (listener: WebContents) => string[]
}

const cmd = command(
  productName,
  flag('--storage <path>', 'pass custom storage to pear-runtime'),
  flag('--multi', 'allow multiple instances'),
  sloppy({ flags: true, args: true })
)

export const cliArgs = (app.isPackaged ? process.argv.slice(1) : process.argv.slice(2)).filter(
  (arg) => arg !== '--no-sandbox'
)
cmd.parse(cliArgs)

const pearStore = cmd.flags.storage

function isTransferMethod(method: unknown): method is TransferMethod {
  return typeof method === 'string' && method in API.methods
}

function migrateIdentityIfNeeded(oldRoot: string, newRoot: string): void {
  const oldFile = path.join(oldRoot, 'device.json')
  const newFile = path.join(newRoot, 'device.json')
  try {
    if (!fs.existsSync(newFile) && fs.existsSync(oldFile)) {
      fs.mkdirSync(newRoot, { recursive: true })
      fs.cpSync(oldRoot, newRoot, { recursive: true })
    }
  } catch (err) {
    console.warn('[runtime] identity migration failed (non-fatal):', err)
  }
}

async function initDeviceKeychain(client: WorkerClient, identityRoot: string): Promise<void> {
  const keyPath = path.join(identityRoot, 'device.key')
  const available = app.isPackaged && safeStorage.isEncryptionAvailable()

  let sealed: string | null = null
  if (available) {
    try {
      if (fs.existsSync(keyPath)) sealed = safeStorage.decryptString(fs.readFileSync(keyPath))
    } catch (err) {
      console.warn('[runtime] device key decrypt failed:', err)
    }
  }

  try {
    await client.ready
    const reply = await client.initDeviceSecret(
      available ? { mode: 'managed', secret: sealed } : { mode: 'legacy' }
    )
    if (available && reply.secretKey && reply.secretKey !== sealed) {
      await writeFileViaTemp(keyPath, safeStorage.encryptString(reply.secretKey))
    }
  } catch (err) {
    console.warn('[runtime] device key init failed:', err)
  }
}

function appDataDir(name: string): string {
  if (isMac) return path.join(os.homedir(), 'Library', 'Application Support', name)
  if (isLinux) return path.join(os.homedir(), '.config', name)
  return path.join(os.homedir(), 'AppData', 'Roaming', name)
}

function squirrelInstallDir(name: string): string {
  return path.join(os.homedir(), 'AppData', 'Local', name)
}

export function createDesktopRuntime({ broadcast }: { broadcast: Broadcast }): DesktopRuntime {
  let current: WorkerRuntime | null = null
  let pear: PearRuntimeInstance | null = null
  let rememberedRelayConfig: Parameters<WorkerClient['setRelayConfig']>[0] | null = null

  function getPear() {
    if (pear) return pear

    const appPath = getAppPath()
    const name = appPath === null ? `${productName}-dev` : productName
    const dir = pearStore || appDataDir(name)

    if (!pearStore && isWindows) migrateLegacyStore(squirrelInstallDir(name), dir)

    const instance: PearRuntimeInstance = {
      storage: path.join(dir, 'app-storage'),
      run: (workerPath, args) => PearRuntime.run(workerPath, args) as WorkerHandle
    }
    pear = instance

    return instance
  }

  function getWorker(): WorkerRuntime {
    if (current) return current

    const pear = getPear()
    const workerPath = getWorkerEntryPath()
    const workerClientPath = getWorkerClientPath()
    const { createTransferWorkerClient } = _require(workerClientPath) as {
      createTransferWorkerClient: (
        worker: WorkerHandle,
        options?: { onEvent?: (event: RendererTransferEvent) => void }
      ) => WorkerClient
    }

    const identityRoot = path.join(path.dirname(pear.storage), 'identity')
    migrateIdentityIfNeeded(path.join(pear.storage, 'identities'), identityRoot)

    const worker = pear.run(workerPath, [
      `--storage=${pear.storage}`,
      `--identity=${identityRoot}`,
      '--device-type=desktop',
      ...(RELAY_CONF_PUBKEY_HEX ? [`--relay-conf-pubkey=${RELAY_CONF_PUBKEY_HEX}`] : []),
      ...cliArgs.filter((arg) => arg.startsWith('--relay-'))
    ])
    const client = createTransferWorkerClient(worker, {
      onEvent: (message: RendererTransferEvent) => {
        broadcast('pear:worker:event', message)
      }
    })
    initDeviceKeychain(client, identityRoot).catch(() => {})
    const runtime: WorkerRuntime = {
      worker,
      client,
      ready: client.ready
    }

    if (rememberedRelayConfig) {
      const cfg = rememberedRelayConfig
      runtime.ready
        .then(() => runtime.client.setRelayConfig(cfg))
        .catch((err) =>
          console.error('[relay] re-applying relay config on worker respawn failed', err)
        )
    }

    function sendWorkerStdout(data: unknown) {
      process.stdout.write(`[worker] ${String(data)}`)
    }

    function sendWorkerStderr(data: unknown) {
      process.stderr.write(`[worker] ${String(data)}`)
    }

    function onBeforeQuit() {
      worker.destroy()
    }

    function cleanupWorker(err: Error) {
      runtime.client.destroy(err)
      app.removeListener('before-quit', onBeforeQuit)
      worker.stdout.removeListener('data', sendWorkerStdout)
      worker.stderr.removeListener('data', sendWorkerStderr)
      if (current === runtime) current = null
    }

    current = runtime
    worker.stdout.on('data', sendWorkerStdout)
    worker.stderr.on('data', sendWorkerStderr)

    worker.on('error', (err: Error) => {
      console.error('Worker error:', err)
      cleanupWorker(err)
    })

    worker.once('exit', (code: number) => {
      cleanupWorker(new Error(`Worker exited with code ${code}`))
    })

    app.on('before-quit', onBeforeQuit)
    return runtime
  }

  async function startWorker() {
    await getWorker().ready
    return true
  }

  async function invokeWorker(method: TransferMethod, ...args: unknown[]) {
    if (!isTransferMethod(method)) {
      throw new Error(`Unsupported transfer method: ${String(method)}`)
    }

    const runtime = getWorker()
    if (method === 'setRelayConfig') {
      rememberedRelayConfig = {
        ...rememberedRelayConfig,
        ...(args[0] as NonNullable<typeof rememberedRelayConfig>)
      }
    }
    return (runtime.client[method] as (...a: unknown[]) => Promise<unknown>)(...args)
  }

  function disconnectWorker() {
    if (!current) return false
    current.worker.destroy()
    current = null
    return true
  }

  function restartApp() {
    if (isMac) {
      app.relaunch()
    } else if (isLinux && process.env.APPIMAGE) {
      app.relaunch({
        execPath: process.env.APPIMAGE,
        args: [
          '--appimage-extract-and-run',
          ...process.argv.slice(1).filter((arg) => arg !== '--appimage-extract-and-run')
        ]
      })
    } else {
      app.relaunch()
    }

    app.exit(0)
  }

  let linkListener: WebContents | null = null
  let waitingLinks: string[] = []

  function forwardDeepLink(url: string) {
    if (linkListener && !linkListener.isDestroyed()) linkListener.send('app:deep-link', url)
    else waitingLinks = [url]
  }

  function takeDeepLinks(listener: WebContents): string[] {
    linkListener = listener
    const links = waitingLinks
    waitingLinks = []
    return links
  }

  return {
    metadata: {
      pkg,
      productName,
      protocol: PROTOCOL,
      version
    },
    allowMultipleInstances: cmd.flags.multi,
    getPear,
    startWorker,
    invokeWorker,
    disconnectWorker,
    restartApp,
    forwardDeepLink,
    takeDeepLinks
  }
}
