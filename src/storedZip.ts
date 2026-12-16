// ZIP STORE references the original file for large slices. Small groups may
// be inline to avoid creating many thousands of individual browser Blobs.
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let v = i
  for (let bit = 0; bit < 8; bit++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  return v
})

export function crc32(bytes: Uint8Array, previous = 0) {
  let crc = ~previous
  for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255]
  return ~crc >>> 0
}

export type StoredFile = { name: string; crc: number; data: Blob | Uint8Array<ArrayBuffer> }
export function dataSize(data: StoredFile['data']) {
  return data instanceof Blob ? data.size : data.byteLength
}
const max32 = 0xffffffff

// Only size and local header offset fields can exceed 32 bits in this writer.
function extra(sizes: number[]) {
  if (!sizes.length) return new Uint8Array(0)
  const extra = new DataView(new ArrayBuffer(4 + sizes.length * 8))
  extra.setUint16(0, 1, true)
  extra.setUint16(2, 8 * sizes.length, true)
  sizes.forEach((n, i) => extra.setBigUint64(4 + 8 * i, BigInt(n), true))
  return new Uint8Array(extra.buffer)
}

function header(entry: StoredFile, offset: number, central: boolean) {
  const size = dataSize(entry.data)
  const name = new TextEncoder().encode(entry.name)
  const sizes = size >= max32 ? [size, size] : []
  if (central && offset >= max32) sizes.push(offset)
  const ext = extra(sizes)
  const base = central ? 46 : 30
  const view = new DataView(new ArrayBuffer(base + name.length + ext.length))
  const version = sizes.length ? 45 : 20
  view.setUint32(0, central ? 0x02014b50 : 0x04034b50, true)
  if (central) {
    view.setUint16(4, 45, true)
    view.setUint32(42, Math.min(offset, max32), true)
  }
  const v = central ? 6 : 4
  view.setUint16(v, version, true)
  view.setUint16(v + 2, 0x0800, true) // UTF-8 filenames
  view.setUint16(v + 8, 33, true) // 1980-01-01
  view.setUint32(v + 10, entry.crc, true)
  view.setUint32(v + 14, Math.min(size, max32), true)
  view.setUint32(v + 18, Math.min(size, max32), true)
  view.setUint16(v + 22, name.length, true)
  view.setUint16(v + 24, ext.length, true)
  const data = new Uint8Array(view.buffer)
  data.set(name, base)
  data.set(ext, base + name.length)
  return data
}

function end(count: number, offset: number, length: number) {
  const wide = offset >= max32 || length >= max32
  const base = wide ? 76 : 0
  const view = new DataView(new ArrayBuffer(base + 22))
  if (wide) {
    view.setUint32(0, 0x06064b50, true)
    view.setBigUint64(4, 44n, true)
    view.setUint16(12, 45, true)
    view.setUint16(14, 45, true)
    view.setBigUint64(24, BigInt(count), true)
    view.setBigUint64(32, BigInt(count), true)
    view.setBigUint64(40, BigInt(length), true)
    view.setBigUint64(48, BigInt(offset), true)
    view.setUint32(56, 0x07064b50, true)
    view.setBigUint64(64, BigInt(offset + length), true)
    view.setUint32(72, 1, true)
  }
  view.setUint32(base, 0x06054b50, true)
  view.setUint16(base + 8, count, true)
  view.setUint16(base + 10, count, true)
  view.setUint32(base + 12, Math.min(length, max32), true)
  view.setUint32(base + 16, Math.min(offset, max32), true)
  return view.buffer
}

export function storedZip(entries: StoredFile[]) {
  if (!entries.length || entries.length >= 65535) throw Error('Check rows')
  let offset = 0,
    length = 0
  const contents: BlobPart[] = [],
    directory: BlobPart[] = []
  for (const entry of entries) {
    const local = header(entry, offset, false)
    const central = header(entry, offset, true)
    directory.push(central)
    contents.push(local, entry.data)
    offset += local.length + dataSize(entry.data)
    length += central.length
  }
  return new Blob([...contents, ...directory, end(entries.length, offset, length)], {
    type: 'application/zip',
  })
}
