import { canvas, decode } from './redaction.ts'
import {
  compress,
  maxBytes,
  placement,
  names,
  outputSizes,
  type Size,
  type Settings,
} from './photoSettings.ts'

export type Photo = Size & { file: File; thumb: string; focus: number; sample: boolean }
function painter(el: HTMLCanvasElement) {
  const c = el.getContext('2d')
  if (!c || c.isContextLost?.()) throw Error('Could not export. Try a smaller image.')
  c.imageSmoothingQuality = 'high'
  return c
}
export async function openPhoto(file: File) {
  try {
    return await decode(file, 16_000_000)
  } catch {
    throw Error('Choose a valid PNG, JPEG or WebP up to 12 MB, 16 MP and 8,192 pixels per side.')
  }
}
export async function inspect(file: File, sample = false): Promise<Photo> {
  const source = await openPhoto(file)
  try {
    const { width, height } = source
    const ratio = 108 / Math.max(width, height)
    const thumb = canvas(
      Math.max(1, Math.round(width * ratio)),
      Math.max(1, Math.round(height * ratio)),
    )
    painter(thumb).drawImage(source, 0, 0, thumb.width, thumb.height)
    return { file, width, height, focus: 50, thumb: thumb.toDataURL(), sample }
  } finally {
    source.close()
  }
}
function paintMark(
  c: CanvasRenderingContext2D,
  s: Settings,
  { width: w, height: h }: Size,
  logo?: ImageBitmap,
) {
  if (s.mark === 'None') return
  const m = Math.min(w, h) * 0.035
  const limit = Math.min((w * s.scale) / 100, h * 0.65)
  let width = limit,
    height = limit
  if (s.mark === 'Logo') {
    if (!logo) throw Error('Choose a logo.')
    const scale = Math.min(limit / logo.width, (h * 0.45) / logo.height)
    width = logo.width * scale
    height = logo.height * scale
  } else {
    if (!s.text.trim()) throw Error('Enter watermark text.')
    c.font = '600 100px Arial, sans-serif'
    const n = Math.max(1, c.measureText(s.text.trim()).width)
    height = Math.min(h * 0.15, (limit * 100) / n)
    width = (n * height) / 100
    c.font = '600 ' + height + 'px Arial, sans-serif'
  }
  const x =
    s.position === 'Center' ? (w - width) / 2 : s.position.endsWith('right') ? w - width - m : m
  const y =
    s.position === 'Center'
      ? (h - height) / 2
      : s.position.startsWith('Bottom')
        ? h - height - m
        : m
  c.globalAlpha = s.opacity / 100
  if (logo && s.mark === 'Logo') c.drawImage(logo, x, y, width, height)
  else {
    c.textBaseline = 'middle'
    c.fillStyle = s.ink === 'White' ? '#fff' : '#111'
    c.shadowColor = s.ink === 'White' ? '#0009' : '#fff9'
    c.shadowBlur = Math.min(w, h) * 0.006
    c.fillText(s.text.trim(), x, y + height / 2, width)
  }
}
export async function render(
  source: ImageBitmap,
  size: Size,
  settings: Settings,
  focus: number,
  logo?: ImageBitmap,
  signal?: AbortSignal,
) {
  const s = settings
  const out = canvas(size.width, size.height)
  try {
    const c = painter(out)
    if (s.background !== 'Transparent' || s.format === 'jpeg') {
      c.fillStyle = s.background === 'Light gray' ? '#f2f3f5' : '#fff'
      c.fillRect(0, 0, out.width, out.height)
    }
    const frame = placement(source, size, s.crop, s.padding, focus)
    c.drawImage(source, frame.x, frame.y, frame.width, frame.height)
    paintMark(c, s, size, logo)
    const type = 'image/' + s.format
    const result = await compress(
      (q) =>
        new Promise<Blob>((resolve, reject) => {
          signal?.throwIfAborted()
          out.toBlob(
            (blob) => {
              if (!blob || !blob.size || c.isContextLost?.())
                reject(Error('Could not export. Try a smaller image.'))
              else if (blob.type !== type)
                reject(Error('This browser cannot export that format. Try JPG or PNG.'))
              else resolve(blob)
            },
            type,
            q / 100,
          )
        }),
      s.quality,
      maxBytes(s),
    )
    signal?.throwIfAborted()
    return result
  } finally {
    out.width = 0
  }
}
export async function processBatch(
  photos: Photo[],
  settings: Settings,
  logoFile: File | undefined,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const sizes = outputSizes(settings)
  const filenames = names(
    photos.map((p) => p.file),
    settings.prefix,
    settings.format,
  )
  const files: Record<string, Uint8Array> = Object.create(null)
  const logo = settings.mark === 'Logo' && logoFile ? await openPhoto(logoFile) : undefined
  let total = 0,
    done = 0
  try {
    for (const [i, p] of photos.entries()) {
      signal.throwIfAborted()
      const source = await openPhoto(p.file)
      try {
        for (const size of sizes) {
          signal.throwIfAborted()
          const image = await render(source, size, settings, p.focus, logo, signal)
          total += image.size
          if (total > 120 * 1024 * 1024)
            throw Error('Output exceeds 120 MB. Use fewer sizes or smaller batches.')
          progress(++done)
          if (photos.length * sizes.length === 1) return { name: filenames[0], blob: image }
          const path = (sizes.length > 1 ? size.width + 'x' + size.height + '/' : '') + filenames[i]
          files[path] = new Uint8Array(await image.arrayBuffer())
        }
      } finally {
        source.close()
      }
    }
  } finally {
    logo?.close()
  }
  signal.throwIfAborted()
  const { zipSync } = await import('fflate')
  signal.throwIfAborted()
  const zip = zipSync(files, { level: 0 })
  return {
    name: 'product-photos.zip',
    blob: new Blob([new Uint8Array(zip)], { type: 'application/zip' }),
  }
}
