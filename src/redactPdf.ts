import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { getDocument, type PDFPageProxy } from 'pdfjs-dist'
import './stampPreview'
import type { Box } from './pdfFinance'
import { targets, type Mask } from './redactRules.ts'

async function withPdf<T>(
  file: File,
  signal: AbortSignal,
  run: (pdf: Awaited<ReturnType<typeof getDocument>['promise']>) => Promise<T>,
) {
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const task = getDocument({
    data,
    useWasm: false,
    useWorkerFetch: false,
    enableXfa: false,
    stopAtErrors: true,
  })
  const stop = () => void task.destroy()
  signal.addEventListener('abort', stop, { once: true })
  try {
    const pdf = await task.promise
    return await run(pdf)
  } finally {
    signal.removeEventListener('abort', stop)
    if (!signal.aborted) await task.destroy()
  }
}
export async function pageCounts(files: File[], signal: AbortSignal) {
  if (!files.length || files.length > 25 || files.reduce((n, f) => n + f.size, 0) > 50 * 1024 ** 2)
    throw Error('Use up to 25 PDFs, 50 MB and 100 pages.')
  const counts: number[] = []
  for (const file of files) {
    try {
      counts.push(await withPdf(file, signal, async (pdf) => pdf.numPages))
    } catch {
      throw Error('This file is unreadable or password protected.')
    }
    if (counts.reduce((a, b) => a + b) > 100) throw Error('Use up to 25 PDFs, 50 MB and 100 pages.')
  }
  return counts
}
async function raster(page: PDFPageProxy, signal: AbortSignal, boxes: Box[]) {
  const view = page.getViewport({ scale: 1 })
  const { width, height } = view
  if (Math.min(width, height) < 20 || Math.max(width, height) > 14400)
    throw Error('Unsupported page size or rotation.')
  const scale = Math.min(2.5, 3200 / Math.max(width, height), Math.sqrt(5000000 / (width * height)))
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  try {
    const ctx = canvas.getContext('2d', { alpha: false })!
    await page.render({ canvas, canvasContext: ctx, viewport, background: 'white' }).promise
    signal.throwIfAborted()
    ctx.resetTransform()
    ctx.fillStyle = '#000'
    for (const { x, y, w, h } of boxes) {
      const left = Math.floor(x * canvas.width) - 2,
        top = Math.floor(y * canvas.height) - 2
      ctx.fillRect(
        left,
        top,
        Math.ceil((x + w) * canvas.width) + 2 - left,
        Math.ceil((y + h) * canvas.height) + 2 - top,
      )
    }
    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((v) => (v ? resolve(v) : reject(Error())), 'image/png'),
    )
    return { width, height, png }
  } finally {
    canvas.width = 0
    page.cleanup()
  }
}
export function preview(file: File, page: number, signal: AbortSignal) {
  return withPdf(
    file,
    signal,
    async (pdf) => (await raster(await pdf.getPage(page + 1), signal, [])).png,
  )
}
// No page objects, fonts, attachments, metadata or annotations from the source
// are copied. Only opaque pixels after masking are passed to the new document.
export function redacted(
  file: File,
  index: number,
  masks: Mask[],
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  return withPdf(file, signal, async (pdf) => {
    const output = await PDFDocument.create({ updateMetadata: false })
    let bytes = 0
    for (let page = 0; page < pdf.numPages; page++) {
      signal.throwIfAborted()
      progress(page + 1)
      const { width, height, png } = await raster(
        await pdf.getPage(page + 1),
        signal,
        masks.filter((m) => targets(m, index, page)).map((m) => m.box),
      )
      bytes += png.size
      if (bytes > 75 * 1024 * 1024) throw Error('Output too large. Split the batch.')
      const img = await output.embedPng(await png.arrayBuffer())
      await img.embed()
      output.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height })
    }
    return new Uint8Array(await output.save())
  })
}
export async function examples() {
  const files: File[] = []
  for (const [i, name] of ['Casey Park', 'Sam Rivera'].entries()) {
    const doc = await PDFDocument.create()
    const bold = await doc.embedFont(StandardFonts.HelveticaBold)
    const page = doc.addPage([480, 480])
    page.drawText('Customer record', {
      x: 35,
      y: 410,
      size: 22,
      font: bold,
      color: rgb(0.07, 0.35, 0.33),
    })
    for (const [j, v] of [
      name,
      'ID     1' + (i + 5) + '-392-194',
      'Office supplies',
      'Delivery confirmed',
    ].entries()) {
      page.drawText(v, { x: 35, y: 335 - j * 64, size: 15 })
      page.drawLine({
        start: { x: 35, y: 315 - j * 64 },
        end: { x: 445, y: 315 - j * 64 },
        color: rgb(0.82, 0.86, 0.88),
        thickness: 1,
      })
    }
    files.push(
      new File([new Uint8Array(await doc.save())], 'sample-' + (i + 1) + '.pdf', {
        type: 'application/pdf',
      }),
    )
  }
  return files
}
