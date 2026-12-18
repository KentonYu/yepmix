import { zipSync } from 'fflate'
import { save, type Identity } from './download'
export async function deliver(
  name: string,
  count: number,
  get: (i: number) => Promise<{ name: string; bytes: Uint8Array<ArrayBuffer> }>,
  sample: boolean,
  progress: (i: number) => void,
  signal: AbortSignal,
  identity: Identity = { sample },
) {
  let size = 0
  const files: Record<string, Uint8Array> = {}
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted()
    progress(i + 1)
    const result = await get(i)
    signal.throwIfAborted()
    size += result.bytes.length
    if (size > 120 * 1024 * 1024) throw Error('Output too large. Split the batch.')
    if (count === 1) return save(result.name, result.bytes, 'application/pdf', identity)
    files[result.name] = result.bytes
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  signal.throwIfAborted()
  // Fixed timestamps keep repeat exports eligible for the existing allowance.
  return save(
    name + '.zip',
    new Uint8Array(zipSync(files, { level: 0, mtime: new Date(2000, 0, 1) })),
    'application/zip',
    identity,
  )
}
