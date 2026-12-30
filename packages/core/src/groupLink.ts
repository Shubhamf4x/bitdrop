export const GROUP_LINK_PREFIX = 'bitdrop://group/'

const GROUP_LINK = /bitdrop:\/\/group\/([A-Za-z0-9_-]{86})(?![A-Za-z0-9_-])/

export function extractGroupCode(value: string): string | null {
  return GROUP_LINK.exec(value)?.[1] ?? null
}

export function extractGroupLink(value: string): string | null {
  const code = extractGroupCode(value)
  return code ? `${GROUP_LINK_PREFIX}${code}` : null
}

export function isGroupLink(value: string): boolean {
  return extractGroupCode(value) !== null
}
