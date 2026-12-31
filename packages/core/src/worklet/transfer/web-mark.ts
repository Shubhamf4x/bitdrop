import fs from 'bare-fs'

const WEB_MARK = '[ZoneTransfer]\r\nZoneId=3\r\n'

function isWindows(): boolean {
  const { Bare } = globalThis as { Bare?: { platform?: string } }
  return Bare?.platform === 'win32'
}

export async function writeWebMark(path: string): Promise<void> {
  try {
    await fs.promises.writeFile(`${path}:Zone.Identifier`, WEB_MARK, 'utf8')
  } catch (err) {
    console.warn('Could not mark a received file as coming from the internet', err)
  }
}

export async function markReceived(path: string): Promise<void> {
  if (isWindows()) await writeWebMark(path)
}
