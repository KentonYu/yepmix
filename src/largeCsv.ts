import { shortName } from './zipName.js'
import { ColumnRuns, GroupWriter } from './columnRuns.ts'
import { crc32, storedZip, dataSize } from './storedZip.ts'

export type LargeOptions = {
  method: 'rows' | 'lines' | 'bytes' | 'files' | 'column'
  amount: number
  delimiter: string
  headers: number
  skip: number
  prefix: string
}
export type Chunk = { start: number; end: number; rows: number }
export const blockSize = 4 * 1024 * 1024
const partLimit = 10000
const countError = 'Use up to 10,000 files'
const badCSV = 'Check quotation marks and the selected delimiter.'
type Progress = (ratio: number) => void

// Parse ASCII structural bytes. CR and the first byte of an escaped quote
// may both be the last byte in a block. Neither ends a record on its own.
async function scan(
  file: Blob,
  bom: number,
  delimiter: number,
  block: number,
  onRow: (end: number, lines: number, key: string) => void,
  progress: Progress,
  column = 0,
  ignore = 0,
) {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const keyDecoder = new TextDecoder('utf-8', { ignoreBOM: true })
  const key = new Uint8Array(4096)
  let fields = 1,
    used = 0,
    seen = 0
  function append(c: number) {
    if (used >= key.length) throw Error('Group values must fit in 4 KiB.')
    key[used++] = c
  }
  let quoted = false,
    closing = false,
    fieldStart = true,
    cr = false
  let lines = 1,
    start = bom,
    warning = false,
    firstValue = true
  function finish(end: number) {
    if (column && seen >= ignore && fields < column) throw Error('Check columns')
    onRow(end, lines, used ? keyDecoder.decode(key.subarray(0, used)) : '')
    used = 0
    fields = 1
    seen++
    start = end
    lines = 1
    closing = false
    fieldStart = true
    firstValue = true
  }
  for (let pos = bom; pos < file.size; pos += block) {
    const bytes = new Uint8Array(await file.slice(pos, pos + block).arrayBuffer())
    try {
      decoder.decode(bytes, { stream: pos + bytes.length < file.size })
    } catch {
      throw Error('Check encoding')
    }
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i]
      if (c === 0) throw Error('Check encoding')
      if (cr) {
        cr = false
        if (!quoted) finish(pos + i + Number(c === 10))
        if (c === 10) {
          if (quoted && column === fields && seen >= ignore) append(c)
          continue
        }
      }
      if (column === fields && seen >= ignore) {
        const content = quoted
          ? c !== 34
          : closing
            ? c === 34
            : c !== 34 && c !== 13 && c !== 10 && c !== delimiter
        if (content) append(c)
      }
      if (quoted) {
        if (c === 34) {
          quoted = false
          closing = true
        } else if (c === 10 || c === 13) {
          if (firstValue) warning = true
          lines++
          cr = c === 13
        } else if (!warning && firstValue && c !== 32) {
          warning = c === 61 || c === 43 || c === 45 || c === 64 || c === 9
          firstValue = false
        }
      } else if (closing && c === 34) {
        quoted = true
        closing = false
      } else if (c === 13) cr = true
      else if (c === 10) finish(pos + i + 1)
      else if (c === delimiter) {
        fields++
        fieldStart = true
        firstValue = true
        closing = false
      } else if (closing) throw Error(badCSV)
      else if (c === 34) {
        if (!fieldStart) throw Error(badCSV)
        quoted = true
        fieldStart = false
      } else {
        if (!warning && firstValue && c !== 32) {
          warning = c === 61 || c === 43 || c === 45 || c === 64 || c === 9
          firstValue = false
        }
        fieldStart = false
      }
    }
    progress((pos + bytes.length) / file.size)
  }
  if (quoted) throw Error(badCSV)
  if (start < file.size) finish(file.size)
  return { bom, warning }
}

export async function planLarge(
  file: Blob,
  o: LargeOptions,
  progress: Progress = () => {},
  block = blockSize,
) {
  const { method, amount, delimiter, skip, headers } = o
  if (!Number.isSafeInteger(block) || block <= 0) throw Error('Check format')
  if (!['rows', 'lines', 'bytes', 'files', 'column'].includes(method)) throw Error('Check format')
  if (!Number.isSafeInteger(amount) || amount < 1) throw Error('Enter a positive whole number')
  if (!Number.isSafeInteger(headers) || headers < 0 || !Number.isSafeInteger(skip) || skip < 0)
    throw Error('Check header count')
  if (!/^[\t\x20-\x7e]$/.test(delimiter) || delimiter === '"') throw Error('Invalid delimiter')
  if (method === 'files' && amount > partLimit) throw Error(countError)
  if (file.size > 16 * 1024 ** 3) throw Error('Use up to 16 GiB, including repeated headers.')
  const delim = delimiter.charCodeAt(0)
  const first = new Uint8Array(await file.slice(0, 3).arrayBuffer())
  const bom = first[0] === 239 && first[1] === 187 && first[2] === 191 ? 3 : 0
  let total = 0
  if (method === 'files') {
    await scan(
      file,
      bom,
      delim,
      block,
      () => total++,
      (v) => progress(v / 2),
    )
    total -= headers + skip
    if (total < amount) throw Error('Check rows')
  }
  const runs = method === 'column' ? new ColumnRuns() : undefined
  let headerStart = bom,
    dataStart = bom,
    last = bom,
    seen = 0,
    used = 0,
    rows = 0
  const parts: Chunk[] = []
  function start(end: number) {
    if (parts.length >= partLimit) throw Error(countError)
    parts.push({ start: last, end, rows: 0 })
    used = 0
  }
  const result = await scan(
    file,
    bom,
    delim,
    block,
    (end, lines, key) => {
      seen++
      if (seen <= skip + headers) {
        if (seen <= skip) headerStart = end
        dataStart = end
      } else if (runs) {
        runs.add(key, end)
        rows++
      } else {
        const prefix = bom + dataStart - headerStart
        const size = method === 'bytes' ? end - last : method === 'lines' ? lines : 1
        const limit =
          method === 'bytes'
            ? amount - prefix
            : method === 'files'
              ? Math.floor(total / amount) + Number(parts.length <= total % amount)
              : amount
        if (method === 'bytes' && size > limit) throw Error('A record exceeds the file size')
        if (!parts.length || used + size > limit) start(end)
        const part = parts[parts.length - 1]
        part.end = end
        part.rows++
        rows++
        used += size
      }
      last = end
    },
    (v) => progress(method === 'files' ? (1 + v) / 2 : v),
    runs ? amount : 0,
    headers + skip,
  )
  if (!rows) throw Error('Check header count')
  if (method === 'files' && (total !== rows || parts.length !== amount)) throw Error('Check rows')
  const prefix = new Blob([file.slice(0, bom), file.slice(headerStart, dataStart)])
  if (prefix.size * (runs?.keys.length ?? parts.length) + file.size - dataStart > 16 * 1024 ** 3)
    throw Error('Use up to 16 GiB, including repeated headers.')
  return { prefix, parts, rows, warning: result.warning, dataStart, runs }
}

export async function prepareLarge(file: Blob, o: LargeOptions, progress: Progress = () => {}) {
  const { prefix, parts, rows, warning, dataStart, runs } = await planLarge(file, o, (v) =>
    progress(0.5 * v),
  )
  const count = runs?.keys.length ?? parts.length
  // A ZIP with 25,000 tiny members can cost more in Blob bookkeeping than
  // the data itself. Inline only bounded outputs and never buffer a large input.
  const inline = count > 200 && prefix.size * count + file.size - dataStart <= 64 * 1024 ** 2
  const sizes = new Uint32Array(inline ? count : 0)
  const positions = new Uint32Array(inline ? count : 0)
  if (inline) {
    let start = dataStart
    for (let i = 0; i < (runs?.length ?? parts.length); i++) {
      const end = runs ? runs.end(i) : parts[i].end
      sizes[runs ? runs.owner(i) : i] += end - start
      start = end
    }
  }
  const header = inline ? new Uint8Array(await prefix.arrayBuffer()) : undefined
  const packed = header
    ? Array.from(sizes, (n) => {
        const bytes = new Uint8Array(header.length + n)
        bytes.set(header)
        return bytes
      })
    : undefined
  positions.fill(prefix.size)
  const writers = runs && !inline ? Array.from({ length: count }, () => new GroupWriter(count)) : []
  const crcs = new Uint32Array(count)
  let base = 0
  for (let pos = 0; pos < prefix.size; pos += blockSize) {
    base = crc32(new Uint8Array(await prefix.slice(pos, pos + blockSize).arrayBuffer()), base)
  }
  crcs.fill(base)
  // A fixed-size list of block hashes identifies this file for local batch
  // recovery. Checkout never needs an ArrayBuffer the size of the whole file.
  const digests: ArrayBuffer[] = []
  let index = 0
  for (let pos = 0; pos < file.size; pos += blockSize) {
    const buf = await file.slice(pos, pos + blockSize).arrayBuffer()
    const bytes = new Uint8Array(buf)
    const hash = crypto.subtle.digest('SHA-256', buf)
    let cursor = Math.max(dataStart, pos)
    while (cursor < pos + bytes.length) {
      const owner = runs ? runs.owner(index) : index
      const end = runs ? runs.end(index) : parts[index].end
      const stop = Math.min(end, pos + bytes.length)
      const piece = bytes.subarray(cursor - pos, stop - pos)
      crcs[owner] = crc32(piece, crcs[owner])
      if (packed) {
        packed[owner].set(piece, positions[owner])
        positions[owner] += piece.length
      } else if (runs) writers[owner].append(file, cursor, piece, runs.length > 50000)
      cursor = stop
      if (cursor === end) index++
    }
    digests.push(await hash)
    progress(0.5 + (0.49 * (pos + bytes.length)) / file.size)
  }
  if (index !== (runs?.length ?? parts.length)) throw Error('Check rows')
  const stem = shortName(o.prefix.trim().replace(/[^\p{L}\p{N}_-]/gu, '_'))
  const entries = Array.from({ length: count }, (_, i) => {
    const number = String(i + 1).padStart(Math.max(3, String(count).length), '0')
    const key = runs
      ? '-' + (shortName(runs.keys[i].trim().replace(/[^\p{L}\p{N}._-]/gu, '_')) || 'blank')
      : ''
    const name = (stem ? stem + '-' : '') + number + key + '.csv'
    return {
      name,
      crc: crcs[i],
      data: packed
        ? packed[i]
        : runs
          ? writers[i].finish(prefix)
          : new Blob([prefix, file.slice(parts[i].start, parts[i].end)]),
    }
  })
  return {
    rows,
    warning,
    zip: storedZip(entries),
    digest: new Blob(digests),
    groups: entries.map(({ name, data }, i) => ({
      name,
      size: dataSize(data),
      count: runs ? runs.counts[i] : parts[i].rows,
    })),
  }
}
export type LargeResult = Awaited<ReturnType<typeof prepareLarge>>
