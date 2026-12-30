import { Directory, File, Paths } from 'expo-file-system'
import type { WhatsNewStorage } from '@bitdrop/domain'

const DIRNAME = 'bitdrop'
const SEEN_FILENAME = 'whats-new.version'

function markerDirectory(): Directory | null {
  const documentDirectory = Paths.document
  if (!documentDirectory?.uri) return null
  return new Directory(documentDirectory, DIRNAME)
}

function readLastSeen(): string | null {
  try {
    const dir = markerDirectory()
    if (!dir) return null
    const file = new File(dir, SEEN_FILENAME)
    if (!file.exists) return null
    const value = file.textSync().trim()
    return value.length > 0 ? value : null
  } catch {
    return null
  }
}

function writeLastSeen(version: string): void {
  try {
    const dir = markerDirectory()
    if (!dir) return
    if (!dir.exists) dir.create({ idempotent: true, intermediates: true })
    new File(dir, SEEN_FILENAME).write(version)
  } catch (err) {
    console.warn('whatsNewStorage: saving the seen version failed', err)
  }
}

export const whatsNewStorage: WhatsNewStorage = { readLastSeen, writeLastSeen }
