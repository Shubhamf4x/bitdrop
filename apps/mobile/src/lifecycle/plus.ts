import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import { DEFAULT_PALETTE, normalizePalette, type PaletteName } from '@bitdrop/components'
import { plusStore, refreshPlus, startPlus, usePlusStore, type SavedPlus } from '@bitdrop/domain'
import {
  buyPlayPlus,
  isPlayPlusAvailable,
  onPlayPlusChanged,
  readPlayPlus,
  setAppIcon
} from '@/modules/play-plus'

interface SavedLook extends SavedPlus {
  palette: PaletteName
  icon: PaletteName
}

const DIRNAME = 'bitdrop'
const FILENAME = 'plus.json'

const listeners = new Set<() => void>()
let saved: SavedLook = load()

function load(): SavedLook {
  let raw: Partial<Record<keyof SavedLook, unknown>> = {}
  try {
    const file = new File(new Directory(Paths.document, DIRNAME), FILENAME)
    if (file.exists) raw = JSON.parse(file.textSync()) ?? {}
  } catch (error) {
    console.warn('plus: reading saved settings failed', error)
  }
  return {
    owned: raw.owned === true,
    offered: raw.offered === true,
    palette: normalizePalette(raw.palette as string),
    icon: normalizePalette(raw.icon as string)
  }
}

function save(change: Partial<SavedLook>): void {
  saved = { ...saved, ...change }
  for (const listener of listeners) listener()
  try {
    const dir = new Directory(Paths.document, DIRNAME)
    if (!dir.exists) dir.create({ idempotent: true, intermediates: true })
    new File(dir, FILENAME).write(JSON.stringify(saved))
  } catch (error) {
    console.warn('plus: saving settings failed', error)
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePalette(): PaletteName {
  const owned = usePlusStore((s) => s.owned)
  const palette = useSyncExternalStore(subscribe, () => saved.palette)
  return owned ? palette : DEFAULT_PALETTE
}

export function useAppIcon(): PaletteName {
  return useSyncExternalStore(subscribe, () => saved.icon)
}

export function choosePalette(palette: PaletteName): void {
  save({ palette })
}

export async function chooseAppIcon(icon: PaletteName): Promise<void> {
  await setAppIcon(icon)
  save({ icon })
}

export function startMobilePlus(): void {
  if (!isPlayPlusAvailable()) return
  plusStore.subscribe((state, before) => {
    if (state.owned || !before.owned || saved.icon === DEFAULT_PALETTE) return
    chooseAppIcon(DEFAULT_PALETTE).catch((error) => console.warn('plus: icon reset failed', error))
  })
  startPlus({
    read: readPlayPlus,
    buy: buyPlayPlus,
    onChanged: onPlayPlusChanged,
    load: () => saved,
    save
  })
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshPlus()
  })
}
