// Each consecutive run needs an absolute byte offset and a 16-bit group id.
// Use typed blocks instead of a JS array of millions of range objects.
const block = 65536
const fragmentLimit = 12_000_000
export class ColumnRuns {
  private offsets: Float64Array[] = []
  private ids: Uint16Array[] = []
  private groups = new Map<string, number>()
  readonly keys: string[] = []
  readonly counts: number[] = []
  length = 0
  add(key: string, end: number) {
    let id = this.groups.get(key)
    if (id === undefined) {
      if (this.keys.length === 25000) throw Error('Use up to 25,000 files')
      id = this.keys.length
      this.groups.set(key, id)
      this.keys.push(key)
      this.counts.push(0)
    }
    this.counts[id]++
    if (this.length && this.owner(this.length - 1) === id) {
      const last = this.length - 1
      this.offsets[Math.floor(last / block)][last % block] = end
      return
    }
    if (this.length >= fragmentLimit)
      throw Error('Too many alternating groups. Sort by the split column first.')
    const j = this.length % block
    if (!j) {
      this.offsets.push(new Float64Array(block))
      this.ids.push(new Uint16Array(block))
    }
    this.offsets.at(-1)![j] = end
    this.ids.at(-1)![j] = id
    this.length++
  }
  owner(i: number) {
    return this.ids[Math.floor(i / block)][i % block]
  }
  end(i: number) {
    return this.offsets[Math.floor(i / block)][i % block]
  }
}

// For interleaved rows, coalesce short fragments before giving them to the
// browser. A Blob per row would exhaust browser metadata on long files.
export class GroupWriter {
  private bytes?: Uint8Array<ArrayBuffer>
  private filled = 0
  private pieces: Blob[] = []
  private capacity: number
  constructor(count: number) {
    this.capacity = Math.max(4096, Math.min(1024 * 1024, Math.floor((64 * 1024 ** 2) / count)))
  }
  private flush() {
    if (this.filled && this.bytes) {
      this.pieces.push(new Blob([this.bytes.subarray(0, this.filled)]))
      this.filled = 0
    }
  }
  append(file: Blob, start: number, bytes: Uint8Array, fragmented: boolean) {
    if (!fragmented || bytes.length >= this.capacity) {
      this.flush()
      this.pieces.push(file.slice(start, start + bytes.length))
      return
    }
    if (!this.bytes) this.bytes = new Uint8Array(this.capacity)
    if (bytes.length + this.filled > this.capacity) this.flush()
    this.bytes.set(bytes, this.filled)
    this.filled += bytes.length
  }
  finish(prefix: Blob) {
    this.flush()
    this.bytes = undefined
    return new Blob([prefix, ...this.pieces])
  }
}
