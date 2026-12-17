import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib'
import { layout, position, papers, at, type Layout, type Batch, type Options } from './mailMerge.ts'

async function fonts(doc: PDFDocument) {
  const normal = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  return (strong: boolean) => (strong ? bold : normal)
}
function supported(font: PDFFont) {
  const allowed = new Set(font.getCharacterSet())
  return (text: string) => Array.from(text).every((ch) => allowed.has(ch.codePointAt(0)!))
}
export async function fontMeasure() {
  const font = await fonts(await PDFDocument.create())
  const latin = supported(font(false))
  const ctx = document.createElement('canvas').getContext('2d')!
  const cache = new Map<string, number>()
  const measure = (text: string, bold: boolean) => {
    if (!latin(text)) {
      ctx.font = (bold ? 'bold ' : '') + '100px Arial,sans-serif'
      return ctx.measureText(text).width / 100
    }
    // pdf-lib draws standard fonts character by character, without kerning.
    let w = 0
    for (const ch of text) {
      const key = (bold ? 'b' : 'n') + ch
      if (!cache.has(key)) cache.set(key, font(bold).widthOfTextAtSize(ch, 1))
      w += cache.get(key)!
    }
    return w
  }
  return measure
}
export async function preflight(batch: Batch, opts: Options) {
  const measure = await fontMeasure()
  const layouts = new Map<number, Layout | null>()
  const overflow: number[] = []
  let shrunk = 0
  for (const item of batch.labels) {
    if (layouts.has(item.row)) continue
    const l = layout(item.lines, opts, measure)
    if (!l) overflow.push(item.row)
    else if (l.size < opts.font) shrunk++
    layouts.set(item.row, l)
  }
  return { layouts, overflow, shrunk, batch }
}
export type Plan = Awaited<ReturnType<typeof preflight>>
export function drawLines(l: Layout, opts: Options) {
  const stock = papers[opts.paper]
  return l.lines.map((line, i) => ({
    ...line,
    size: l.size,
    x: opts.center ? (stock.width - line.width) / 2 : 9,
    y: (stock.height - l.lines.length * l.size * 1.16) / 2 + l.size * (0.88 + i * 1.16),
  }))
}
// Rasterize only lines that cannot use Helvetica's WinAnsi character set.
// Keep the rest selectable. The browser supplies local fonts for other scripts.
function raster(line: { text: string; size: number; width: number; bold: boolean }) {
  const scale = 300 / 72
  const c = document.createElement('canvas')
  c.width = Math.ceil((line.width + 2) * scale)
  c.height = Math.ceil(line.size * 1.3 * scale)
  const ctx = c.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.font = (line.bold ? 'bold ' : '') + line.size + 'px Arial,sans-serif'
  ctx.fillText(line.text, 1, line.size, line.width)
  // These are single lines, never entire pages. Chromium can defer each
  // toBlob callback until idle, serializing long waits for non-Latin invoices.
  const png = c.toDataURL('image/png')
  c.width = 0
  if (!png.startsWith('data:image/png;base64,')) throw Error('Download failed. Try again.')
  return png
}

export async function writer(doc: PDFDocument) {
  const font = await fonts(doc)
  const latin = supported(font(false))
  const images = new Map<string, ReturnType<typeof doc.embedPng>>()
  return async (
    page: PDFPage,
    line: { text: string; size: number; width: number; bold: boolean },
    left: number,
    base: number,
  ) => {
    if (latin(line.text))
      page.drawText(line.text, { x: left, y: base, size: line.size, font: font(line.bold) })
    else {
      const key = JSON.stringify([line.text, line.size, line.bold])
      if (!images.has(key)) images.set(key, doc.embedPng(raster(line)))
      const img = await images.get(key)!
      page.drawImage(img, {
        x: left - 1,
        y: base + line.size - (img.height * 72) / 300,
        width: (img.width * 72) / 300,
        height: (img.height * 72) / 300,
      })
      await img.embed()
    }
  }
}
export async function printPDF(o: Options, plan?: Plan) {
  if (plan?.overflow.length) throw Error('Some labels do not fit.')
  const doc = await PDFDocument.create()
  const text = await writer(doc)
  const font = plan ? null : await fonts(doc)
  const stock = papers[o.paper]
  const { w, h, width, height, cols, rows } = stock
  const total = plan?.batch.pages ?? 1
  for (let n = 0; n < total; n++) {
    const page = doc.addPage([w, h])
    for (let i = 0; i < cols * rows; i++) {
      const { x, y } = position(stock, i, o.offsetX, o.offsetY)
      if (!plan) {
        page.drawRectangle({
          x: x + 1,
          y: h - y - height + 1,
          width: width - 2,
          height: height - 2,
          borderColor: rgb(0.45, 0.45, 0.45),
          borderWidth: 0.5,
        })
        page.drawText(String(i + 1), {
          x: x + width / 2 - 5,
          y: h - y - height / 2 - 5,
          font: font!(false),
          size: 10,
        })
        continue
      }
      const item = at(plan.batch, o, n, i)
      if (!item) continue
      const l = plan.layouts.get(item.row)!
      for (const line of drawLines(l, o)) {
        const left = x + line.x,
          base = h - y - line.y
        await text(page, line, left, base)
      }
    }
    if (n % 10 === 9) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return new Uint8Array(await doc.save())
}
