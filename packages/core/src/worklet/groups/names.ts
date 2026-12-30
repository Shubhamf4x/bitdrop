import { HIDDEN_CHARS } from '../transfer/file-names'

export function cleanLabel(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return ''
  const cleaned = value.replace(HIDDEN_CHARS, ' ').replace(/\s+/g, ' ').trim()
  return Array.from(cleaned).slice(0, maxLength).join('').trim()
}

export function isCleanLabel(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && cleanLabel(value, maxLength) === value
}
