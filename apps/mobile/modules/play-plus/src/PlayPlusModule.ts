import { requireOptionalNativeModule } from 'expo-modules-core'
import type { PlusUpdate } from '@bitdrop/domain'

interface PlayPlusNativeModule {
  read(): Promise<PlusUpdate>
  buy(): Promise<void>
  setIcon(name: string): Promise<void>
  addListener(event: 'onChanged', listener: (update: PlusUpdate) => void): { remove: () => void }
}

const nativeModule = requireOptionalNativeModule<PlayPlusNativeModule>('PlayPlus')

export function isPlayPlusAvailable(): boolean {
  return nativeModule != null
}

export function readPlayPlus(): Promise<PlusUpdate> {
  return nativeModule ? nativeModule.read() : Promise.resolve({ failed: true })
}

export function buyPlayPlus(): Promise<void> {
  return nativeModule
    ? nativeModule.buy()
    : Promise.reject(new Error('Purchases are only available on Android'))
}

export function setAppIcon(name: string): Promise<void> {
  return nativeModule ? nativeModule.setIcon(name) : Promise.resolve()
}

export function onPlayPlusChanged(listener: (update: PlusUpdate) => void): () => void {
  if (!nativeModule) return () => {}
  const subscription = nativeModule.addListener('onChanged', listener)
  return () => subscription.remove()
}
