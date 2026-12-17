export type Mode = 'mergepdf' | 'compresspdf' | 'imagepdf' | 'pdfimages' | 'pdfcompare' | 'pdftext'
export type Input = { file: File; pages: number; range: string; rotate: number }
export type Settings = {
  dpi: number
  quality: number
  format: 'jpg' | 'png'
  paper: 'auto' | 'A4' | 'Letter'
  margin: number
  crop: number
  threshold: number
  language: string
  ocr: 'auto' | 'always' | 'never'
  markdown: boolean
}
export const defaults: Settings = {
  dpi: 144,
  quality: 78,
  format: 'jpg',
  paper: 'auto',
  margin: 0,
  crop: 0,
  threshold: 24,
  language: 'eng',
  ocr: 'auto',
  markdown: false,
}
export const tooLarge = 'Use up to 25 files, 50 MB and 100 pages.'
export const outputLimit = 'Output too large. Split the batch.'
export function selection(range: string, count: number) {
  if (!range.trim()) return Array.from({ length: count }, (_, i) => i)
  const seen = new Set<number>()
  const invalid = 'Check the page range.'
  for (const part of range.split(',')) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part.trim())
    if (!match) throw Error(invalid)
    const a = +match[1],
      b = +(match[2] ?? match[1])
    if (!a || !b || Math.max(a, b) > count) throw Error(invalid)
    for (let n = a; ; n += a > b ? -1 : 1) {
      if (seen.has(n - 1)) throw Error(invalid)
      seen.add(n - 1)
      if (n === b) break
    }
  }
  return [...seen]
}
export function placement(w: number, h: number, o: Settings) {
  const pad = (o.margin * 72) / 25.4
  const [width, height] =
    o.paper === 'auto'
      ? [w * 0.5 + pad * 2, h * 0.5 + pad * 2]
      : o.paper === 'A4'
        ? [595.28, 841.89]
        : [612, 792]
  const scale = Math.min((width - 2 * pad) / w, (height - 2 * pad) / h)
  return {
    width,
    height,
    draw: {
      x: (width - w * scale) / 2,
      y: (height - h * scale) / 2,
      width: w * scale,
      height: h * scale,
    },
  }
}
// Render a change map in the second image buffer. Equal pixels fade to gray.
export function difference(a: Uint8ClampedArray, b: Uint8ClampedArray, threshold: number) {
  let changed = 0
  for (let i = 0; i < b.length; i += 4) {
    const delta = Math.max(
      Math.abs(a[i] - b[i]),
      Math.abs(a[i + 1] - b[i + 1]),
      Math.abs(a[i + 2] - b[i + 2]),
    )
    if (delta > threshold) {
      const added = a[i] + a[i + 1] + a[i + 2] >= b[i] + b[i + 1] + b[i + 2]
      b[i] = added ? 210 : 28
      b[i + 1] = added ? 37 : 95
      b[i + 2] = added ? 52 : 210
      changed++
    } else b[i] = b[i + 1] = b[i + 2] = 172 + (b[i] + b[i + 1] + b[i + 2]) * 0.108
  }
  return changed
}
