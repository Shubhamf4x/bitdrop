import { Directory, File, Paths } from 'expo-file-system'

const DIRNAME = 'bitdrop'
const FILENAME = 'motion.reduced'

export function isReduceMotionSaved(): boolean {
  try {
    if (!Paths.document?.uri) return false
    return new File(new Directory(Paths.document, DIRNAME), FILENAME).exists
  } catch {
    return false
  }
}

export function saveReduceMotion(reduced: boolean): void {
  try {
    if (!Paths.document?.uri) return
    const dir = new Directory(Paths.document, DIRNAME)
    if (!dir.exists) dir.create({ idempotent: true, intermediates: true })
    const file = new File(dir, FILENAME)
    if (reduced && !file.exists) file.create()
    if (!reduced && file.exists) file.delete()
  } catch (err) {
    console.warn('motionStorage: saveReduceMotion failed', err)
  }
}
