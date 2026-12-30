import b4a from 'b4a'

export const HIDDEN_CHARS =
  /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g
const FORBIDDEN_FILE_CHARS = /[<>:"/\\|?*]/g
const RESERVED_FILE_NAME = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i
const MAX_FILE_NAME_BYTES = 200

const FALLBACK_FILE_NAME = 'file'

function byteLength(value: string): number {
  return b4a.byteLength(value)
}

function shorten(value: string, maxBytes: number): string {
  const chars = Array.from(value)
  while (chars.length > 0 && byteLength(chars.join('')) > maxBytes) chars.pop()
  return chars.join('')
}

export function cleanFileName(value: unknown): string {
  if (typeof value !== 'string') return FALLBACK_FILE_NAME
  const cleaned = value
    .replace(HIDDEN_CHARS, '')
    .replace(FORBIDDEN_FILE_CHARS, '_')
    .replace(/[. ]+$/, '')
    .replace(/^ +/, '')
  const named = RESERVED_FILE_NAME.test(cleaned) ? `_${cleaned}` : cleaned
  if (named.length === 0) return FALLBACK_FILE_NAME

  const dot = named.lastIndexOf('.')
  const extension = dot > 0 && named.length - dot <= 12 ? named.slice(dot) : ''
  const base = extension ? named.slice(0, dot) : named
  const shortened = shorten(base, MAX_FILE_NAME_BYTES - byteLength(extension)) + extension
  return shortened.replace(/[. ]+$/, '')
}

export function isCleanFileName(value: unknown): value is string {
  return typeof value === 'string' && cleanFileName(value) === value
}

export function cleanRelativePath(value: string): string {
  return value
    .split(/[/\\]/)
    .filter((segment) => segment.length > 0)
    .map(cleanFileName)
    .join('/')
}
