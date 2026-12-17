export type Size = { width: number; height: number }
export const presets = {
  Square: [2048, 2048],
  Landscape: [2000, 1500],
  Portrait: [1080, 1350],
  Thumbnail: [600, 600],
  'Custom size': [0, 0],
} as const
export type Preset = keyof typeof presets
export type Settings = {
  sizes: Preset[]
  width: string
  height: string
  format: 'jpeg' | 'png' | 'webp'
  crop: boolean
  padding: number
  background: 'White' | 'Light gray' | 'Transparent'
  quality: number
  limit: string
  mark: 'None' | 'Text' | 'Logo'
  text: string
  ink: 'White' | 'Black'
  position: 'Bottom right' | 'Bottom left' | 'Center' | 'Top right' | 'Top left'
  scale: number
  opacity: number
  prefix: string
}
export const defaults: Settings = {
  sizes: ['Square'],
  width: '1600',
  height: '1600',
  format: 'jpeg',
  crop: false,
  padding: 0,
  background: 'White',
  quality: 85,
  limit: '',
  mark: 'None',
  text: '',
  ink: 'White',
  position: 'Bottom right',
  scale: 23,
  opacity: 80,
  prefix: '',
}
export const types = { jpeg: 'JPG', png: 'PNG', webp: 'WebP' }
export function outputSizes(s: Settings) {
  const sizes = s.sizes.map((key) => {
    const [width, height] =
      key === 'Custom size' ? [Number(s.width), Number(s.height)] : presets[key]
    if (key === 'Custom size' && ![s.width, s.height].every((v) => /^\d+$/.test(v)))
      throw Error('Use 64 to 4,000 pixels per side.')
    if (![width, height].every((n) => Number.isInteger(n) && n >= 64 && n <= 4000))
      throw Error('Use 64 to 4,000 pixels per side.')
    return { width, height, key }
  })
  if (!sizes.length) throw Error('Choose at least one size.')
  if (new Set(sizes.map(label)).size !== sizes.length)
    throw Error('Choose a different custom size.')
  return sizes
}
export function label(size: Size) {
  return size.width + '×' + size.height
}
export function placement(
  input: Size,
  output: Size,
  crop: boolean,
  padding: number,
  focus: number,
) {
  const { width: w, height: h } = output
  const scale = crop
    ? Math.max(w / input.width, h / input.height)
    : Math.min(w / input.width, h / input.height) * (1 - padding / 50)
  const width = input.width * scale,
    height = input.height * scale
  const offset = crop ? focus / 100 : 0.5
  return { x: (w - width) * offset, y: (h - height) * offset, width, height, scale }
}
export function names(files: { name: string }[], prefix: string, format: Settings['format']) {
  const used = new Set<string>()
  return files.map(({ name }, index) => {
    const raw = prefix.trim() || name.replace(/\.[^.]*$/, '')
    let stem =
      [
        ...raw
          .normalize('NFC')
          .replace(/[^\p{L}\p{N}_. -]/gu, '-')
          .replace(/\.{2,}/g, '-'),
      ]
        .slice(0, 54)
        .join('')
        .replace(/^[. -]+|[. -]+$/g, '') || 'photo'
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) stem = '_' + stem
    if (prefix.trim()) stem += '-' + String(index + 1).padStart(3, '0')
    let next = stem
    for (let i = 2; used.has(next.toLowerCase()); i++) next = stem + '-' + i
    used.add(next.toLowerCase())
    return next + '.' + (format === 'jpeg' ? 'jpg' : format)
  })
}
export function maxBytes(s: Settings) {
  if (s.format === 'png' || s.limit === '') return Infinity
  if (!/^\d+$/.test(s.limit) || +s.limit < 1 || +s.limit > 50000)
    throw Error('Enter a limit from 1 to 50,000 KB.')
  return +s.limit * 1000
}
// Return a real encoded file under the cap, or stop the entire export.
export async function compress(
  encode: (quality: number) => Promise<Blob>,
  quality: number,
  limit: number,
) {
  let high = quality
  const initial = await encode(high)
  if (initial.size <= limit) return initial
  let low = 10
  let best = await encode(low)
  if (best.size > limit) throw Error('Size limit too low. Raise it or reduce the dimensions.')
  while (high - low > 1) {
    const q = Math.floor((high + low) / 2)
    const blob = await encode(q)
    if (blob.size <= limit) {
      low = q
      best = blob
    } else high = q
  }
  return best
}
