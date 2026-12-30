let reduced = false
const listeners = new Set<() => void>()

export function setReduceMotion(value: boolean): void {
  reduced = value
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.toggleAttribute('data-reduce-motion', value)
  }
  listeners.forEach((listener) => listener())
}

export function getReduceMotion(): boolean {
  return reduced
}

export function subscribeReduceMotion(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
