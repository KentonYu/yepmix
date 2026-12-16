// Keep full code points when limiting an extracted filename on UTF-8 file systems.
const encoder = new TextEncoder()
export function shortName(s, limit = 96) {
  if (s.length * 3 <= limit) return s
  const bytes = new Uint8Array(limit)
  const { read } = encoder.encodeInto(s, bytes)
  return s.slice(0, read)
}
