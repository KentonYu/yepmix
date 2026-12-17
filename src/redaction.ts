export type Point = { x: number; y: number }
export type Box = Point & { w: number; h: number }
export type Style = 'Mosaic' | 'Black' | 'Stripes' | 'Soft blur'
export type Mask = {
  style: Style
  pattern?: HTMLCanvasElement
  boxes: Box[]
  stroke?: { width: number; points: Point[] }
}
export type Source = ImageBitmap | HTMLCanvasElement
export const maxImages = 10
export const maxPixels = 24_000_000

export function box(a: Point, b: Point): Box {
  const x = Math.floor(Math.min(a.x, b.x)),
    y = Math.floor(Math.min(a.y, b.y))
  return {
    x,
    y,
    w: Math.max(1, Math.ceil(Math.max(a.x, b.x)) - x),
    h: Math.max(1, Math.ceil(Math.max(a.y, b.y)) - y),
  }
}
export function canvas(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
export function context(el: HTMLCanvasElement) {
  const c = el.getContext('2d', { alpha: false })
  if (!c || c.isContextLost?.()) throw Error('canvas')
  return c
}

// All pattern pixels are generated independently of the image. Reuse the same
// tile for the preview and export. No sampling, alpha blending or blur.
export function mask(style: Style, boxes: Box[], source: Source): Mask {
  if (style === 'Black' || style === 'Soft blur') return { style, boxes }
  const step = Math.max(3, Math.min(24, Math.round(Math.max(source.width, source.height) / 80)))
  const pattern = canvas(16 * step, 16 * step)
  const ctx = context(pattern)
  if (style === 'Mosaic') {
    const noise = crypto.getRandomValues(new Uint8Array(256))
    const colors = [
      '#202c41',
      '#43516a',
      '#6b7890',
      '#94a2b9',
      '#aab6ca',
      '#35435c',
      '#566782',
      '#8290aa',
    ]
    for (let i = 0; i < 256; i++) {
      const x = i % 16,
        y = Math.floor(i / 16)
      ctx.fillStyle = colors[noise[i] % 8]
      ctx.fillRect(x * step, y * step, step, step)
    }
  } else {
    ctx.fillStyle = '#263346'
    ctx.fillRect(0, 0, pattern.width, pattern.height)
    ctx.strokeStyle = '#52627b'
    ctx.lineWidth = step
    for (let i = -16; i <= 16; i += 2) {
      ctx.beginPath()
      ctx.moveTo(i * step, pattern.height)
      ctx.lineTo((i + 16) * step, 0)
      ctx.stroke()
    }
  }
  return { style, boxes, pattern }
}

export function paint(ctx: CanvasRenderingContext2D, m: Mask) {
  // Soft blur is an opt-in cosmetic effect for faces. Sample only the
  // current flattened preview so it cannot overwrite a prior opaque cover.
  if (m.style === 'Soft blur') {
    const small = canvas(5, 5)
    const c = context(small)
    c.imageSmoothingQuality = 'high'
    for (const { x, y, w, h } of m.boxes) {
      c.drawImage(ctx.canvas, x, y, w, h, 0, 0, 5, 5)
      ctx.drawImage(small, x, y, w, h)
    }
    small.width = 0
    return
  }
  ctx.fillStyle = m.pattern ? (ctx.createPattern(m.pattern, 'repeat') ?? '#000') : '#000'
  for (const b of m.boxes) ctx.fillRect(b.x, b.y, b.w, b.h)
  if (!m.stroke) return
  // Sweep square, integer-aligned stamps. Canvas strokes would leave
  // partially transparent antialiased pixels along the edge.
  const { points, width } = m.stroke
  points.forEach((b, i) => {
    const a = points[i - 1] ?? b
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (width / 4)))
    for (let j = 1; j <= steps; j++) {
      const x = a.x + ((b.x - a.x) * j) / steps,
        y = a.y + ((b.y - a.y) * j) / steps
      ctx.fillRect(Math.floor(x - width / 2), Math.floor(y - width / 2), width + 1, width + 1)
    }
  })
}
export function render(
  source: Source,
  masks: Mask[],
  target = canvas(source.width, source.height),
) {
  const ctx = context(target)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, target.width, target.height)
  ctx.drawImage(source, 0, 0)
  for (const m of masks) paint(ctx, m)
  if (ctx.isContextLost?.()) throw Error('canvas')
  return target
}

// Read dimensions before decoding to reject oversized or mislabelled inputs.
export function dimensions(b: Uint8Array) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const tag = (n: number) => String.fromCharCode(...b.slice(n, n + 4))
  if (view.getUint32(0) === 0x89504e47 && tag(12) === 'IHDR')
    return [view.getUint32(16), view.getUint32(20)]
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    const type = tag(12)
    if (type === 'VP8X')
      return [1 + (view.getUint32(24, true) & 0xffffff), 1 + (view.getUint32(27, true) & 0xffffff)]
    if (type === 'VP8 ') return [view.getUint16(26, true) & 16383, view.getUint16(28, true) & 16383]
    if (type === 'VP8L') {
      const size = view.getUint32(21, true)
      return [(size & 16383) + 1, ((size >>> 14) & 16383) + 1]
    }
  }
  if (view.getUint16(0) === 0xffd8) {
    let offset = 2
    while (offset < b.length && b[offset] === 255) {
      while (b[offset] === 255) offset++
      const mark = b[offset++]
      if (mark === 0xda || mark === 0xd9) break
      const length = view.getUint16(offset)
      if (length < 2) break
      if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark))
        return [view.getUint16(offset + 5), view.getUint16(offset + 3)]
      offset += length
    }
  }
  throw Error('format')
}

export async function decode(file: File, available: number) {
  if (file.size > 12 * 1024 * 1024) throw Error('size')
  const [w, h] = dimensions(new Uint8Array(await file.arrayBuffer()))
  if (!w || !h || Math.max(w, h) > 8192 || w * h > Math.min(16_000_000, available))
    throw Error('size')
  const image = await createImageBitmap(file)
  if (image.width * image.height !== w * h || Math.max(image.width, image.height) > 8192) {
    image.close()
    throw Error('size')
  }
  return image
}

// Only copy the PNG data needed to display the flattened RGB(A) pixels.
// No EXIF, GPS, text, thumbnails, source filenames or trailing bytes.
export function pixelChunks(data: Uint8Array) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const chunks = [data.slice(0, 8)]
  let pixels = false
  for (let i = 8; i + 12 <= data.length;) {
    const end = i + view.getUint32(i) + 12
    if (end > data.length) break
    const type = String.fromCharCode(...data.subarray(i + 4, i + 8))
    if (i === 8 && type !== 'IHDR') break
    if (type === 'IDAT') pixels = true
    if (['IHDR', 'IDAT', 'IEND'].includes(type)) chunks.push(data.slice(i, end))
    if (type === 'IEND' && pixels) return new Blob(chunks, { type: 'image/png' })
    i = end
  }
  throw Error('png')
}

export async function exportPNG(source: Source, masks: Mask[]) {
  if (!masks.length) throw Error('empty')
  const output = render(source, masks)
  try {
    const blob = await new Promise<Blob>((resolve, reject) =>
      output.toBlob((v) => (v ? resolve(v) : reject(Error('png'))), 'image/png'),
    )
    context(output)
    return pixelChunks(new Uint8Array(await blob.arrayBuffer()))
  } finally {
    output.width = 0
  }
}
