const KEY = 'bitdrop.motion.reduced'

export function isReduceMotionSaved(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function saveReduceMotion(reduced: boolean): void {
  try {
    window.localStorage.setItem(KEY, reduced ? '1' : '0')
  } catch (error) {
    console.warn('motionStorage: saveReduceMotion failed', error)
  }
}
