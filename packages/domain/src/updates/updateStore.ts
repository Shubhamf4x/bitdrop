import { create } from 'zustand'
import { findUpdate, type AppUpdate, type UpdatePlatform } from './manifest'

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'upToDate'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'

export type UpdatePrompt = 'closed' | 'auto' | 'manual'

export type UpdateFailure = 'check' | 'download' | 'install'

export interface UpdateState {
  phase: UpdatePhase
  update: AppUpdate | null
  progress: number | null
  failure: UpdateFailure | null
  prompt: UpdatePrompt
}

export interface DismissedUpdate {
  version: string
  at: number
}

export interface UpdatePort {
  platform: UpdatePlatform
  currentVersion: string
  fetchManifest: () => Promise<unknown>
  download: (
    update: AppUpdate,
    onProgress: (fraction: number) => void
  ) => Promise<'ready' | 'external'>
  install: (update: AppUpdate) => Promise<void>
  readDismissed: () => DismissedUpdate | null
  writeDismissed: (dismissed: DismissedUpdate) => void
}

const REMIND_AFTER_MS = 3 * 24 * 60 * 60 * 1000
const FIRST_CHECK_DELAY_MS = 10 * 1000
const CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000

const initialState: UpdateState = {
  phase: 'idle',
  update: null,
  progress: null,
  failure: null,
  prompt: 'closed'
}

export const updateStore = create<UpdateState>()(() => initialState)
export const useUpdateStore = updateStore

let port: UpdatePort | null = null

export function bindUpdates(next: UpdatePort | null): void {
  port = next
  updateStore.setState(initialState, true)
}

export function updatesSupported(): boolean {
  return port !== null
}

function shouldPrompt(source: UpdatePort, update: AppUpdate): boolean {
  const dismissed = source.readDismissed()
  if (!dismissed || dismissed.version !== update.version) return true
  const elapsed = Date.now() - dismissed.at
  return elapsed < 0 || elapsed >= REMIND_AFTER_MS
}

function raisePrompt(): UpdatePrompt {
  return updateStore.getState().prompt === 'manual' ? 'manual' : 'auto'
}

function promptAfterCheck(
  source: UpdatePort,
  update: AppUpdate | null,
  manual: boolean
): UpdatePrompt {
  if (!update) return 'closed'
  if (manual) return 'manual'
  return shouldPrompt(source, update) ? raisePrompt() : updateStore.getState().prompt
}

function isBusy(phase: UpdatePhase): boolean {
  return phase !== 'idle' && phase !== 'upToDate' && phase !== 'available'
}

export async function checkForUpdates({ manual }: { manual: boolean }): Promise<void> {
  const source = port
  const previous = updateStore.getState()
  if (!source || isBusy(previous.phase)) return

  updateStore.setState({ phase: 'checking', failure: null })
  try {
    const manifest = await source.fetchManifest()
    const update = findUpdate(manifest, source.platform, source.currentVersion)
    updateStore.setState({
      phase: update ? 'available' : 'upToDate',
      update,
      progress: null,
      prompt: promptAfterCheck(source, update, manual)
    })
  } catch (error) {
    console.warn('Update check failed', error)
    updateStore.setState({
      phase: previous.update ? 'available' : 'idle',
      failure: manual ? 'check' : null
    })
  }
}

export async function downloadUpdate(): Promise<void> {
  const source = port
  const { phase, update } = updateStore.getState()
  if (!source || !update || phase !== 'available') return

  updateStore.setState({ phase: 'downloading', progress: null, failure: null })
  try {
    const result = await source.download(update, (progress) =>
      updateStore.setState({ progress: Math.min(1, Math.max(0, progress)) })
    )
    updateStore.setState(
      result === 'ready'
        ? { phase: 'ready', progress: null, prompt: raisePrompt() }
        : { phase: 'available', progress: null, prompt: 'closed' }
    )
  } catch (error) {
    console.warn('Update download failed', error)
    updateStore.setState({
      phase: 'available',
      progress: null,
      failure: 'download',
      prompt: raisePrompt()
    })
  }
}

export async function installUpdate(): Promise<void> {
  const source = port
  const { phase, update } = updateStore.getState()
  if (!source || !update || phase !== 'ready') return

  updateStore.setState({ phase: 'installing', failure: null })
  try {
    await source.install(update)
    updateStore.setState({ phase: 'ready' })
  } catch (error) {
    console.warn('Update install failed', error)
    updateStore.setState({ phase: 'ready', failure: 'install', prompt: raisePrompt() })
  }
}

export function openUpdatePrompt(): void {
  if (updateStore.getState().update) updateStore.setState({ prompt: 'manual' })
}

export function dismissUpdatePrompt(): void {
  const { phase, update } = updateStore.getState()
  if (port && update && phase === 'available') {
    port.writeDismissed({ version: update.version, at: Date.now() })
  }
  updateStore.setState({ prompt: 'closed' })
}

export function startUpdateChecks(): () => void {
  if (!port) return () => {}
  const check = () => {
    checkForUpdates({ manual: false }).catch((error) => console.warn('Update check failed', error))
  }
  const first = setTimeout(check, FIRST_CHECK_DELAY_MS)
  const repeat = setInterval(check, CHECK_INTERVAL_MS)
  return () => {
    clearTimeout(first)
    clearInterval(repeat)
  }
}

export function parseDismissedUpdate(raw: string | null): DismissedUpdate | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<DismissedUpdate> | null
    if (typeof value?.version !== 'string' || typeof value.at !== 'number') return null
    return { version: value.version, at: value.at }
  } catch {
    return null
  }
}
