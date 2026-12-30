import b4a from 'b4a'
import fs from 'bare-fs'
import sodium from 'sodium-universal'
import { AbortError, type AbortLike } from '../transfer/utils'

const READ_BYTES = 1024 * 1024

export async function hashFile(
  path: string,
  options: { signal?: AbortLike; onProgress?: (bytes: number) => void } = {}
): Promise<{ hash: string; size: number }> {
  const state = b4a.alloc(sodium.crypto_generichash_STATEBYTES)
  sodium.crypto_generichash_init(state, null, sodium.crypto_generichash_BYTES)
  const buffer = b4a.alloc(READ_BYTES)
  const handle = await fs.promises.open(path, 'r')
  let size = 0
  try {
    for (;;) {
      if (options.signal?.aborted) throw new AbortError()
      const { bytesRead } = await handle.read(buffer, 0, READ_BYTES, size)
      if (bytesRead === 0) break
      sodium.crypto_generichash_update(state, buffer.subarray(0, bytesRead))
      size += bytesRead
      options.onProgress?.(size)
    }
  } finally {
    await handle.close()
  }
  const hash = b4a.alloc(sodium.crypto_generichash_BYTES)
  sodium.crypto_generichash_final(state, hash)
  return { hash: b4a.toString(hash, 'hex'), size }
}
