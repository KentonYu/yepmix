import { PDFDocument, degrees, PDFName, PDFArray, StandardFonts, rgb } from 'pdf-lib'
import { getDocument, type PDFDocumentProxy, type PDFPageProxy } from 'pdfjs-dist'
import { zipSync } from 'fflate'
import './stampPreview'
import { open, samples } from './stampPdf'
import {
  selection,
  placement,
  difference,
  tooLarge,
  outputLimit,
  type Input,
  type Mode,
  type Settings,
} from './pdfBatchPlan'
import type { Worker as OCR } from 'tesseract.js'

const problem = 'Could not process the PDF.'
const limit = 100 * 1024 ** 2
export type Output = { name: string; blob: Blob; pages: number; caption?: string[] }
const number = (n: number) => String(n + 1).padStart(3, '0')
function canvas(w: number, h: number) {
  if (!Number.isFinite(w + h) || w < 1 || h < 1 || w * h > 9e6) throw Error(tooLarge)
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  const ctx = c.getContext('2d', { alpha: false })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  return c
}
function encode(c: HTMLCanvasElement, quality: number, png = false) {
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(Error(problem))),
      png ? 'image/png' : 'image/jpeg',
      quality / 100,
    ),
  )
}
async function imageCanvas(file: File, rotation: number) {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
  if (!jpeg && bytes.join() !== '137,80,78,71,13,10,26,10') throw Error(problem)
  const bitmap = await createImageBitmap(file)
  try {
    const { width: w, height: h } = bitmap
    if (!w || !h || w * h > 32e6) throw Error(tooLarge)
    const swap = rotation % 180 !== 0
    const scale = Math.min(1, 2800 / Math.max(w, h))
    const c = canvas((swap ? h : w) * scale, (swap ? w : h) * scale)
    const ctx = c.getContext('2d')!
    ctx.translate(c.width / 2, c.height / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    ctx.drawImage(bitmap, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale)
    return c
  } finally {
    bitmap.close()
  }
}
export async function example(mode: Mode) {
  if (mode !== 'imagepdf' && mode !== 'compresspdf') return samples()
  const files = []
  for (const [i, title] of ['Packing list', 'Delivery receipt'].entries()) {
    const c = canvas(1400, 1800)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#186753'
    ctx.fillRect(110, 110, 1180, 12)
    ctx.font = 'bold 68px sans-serif'
    ctx.fillText(title, 110, 258)
    ctx.fillStyle = '#192233'
    ctx.font = '42px sans-serif'
    for (const [n, label] of [
      'Order 0042',
      'Elm Studio',
      'Linen journals      12',
      'Document trays     7',
    ].entries())
      ctx.fillText(label, 110, 400 + 130 * n)
    const jpg = await encode(c, 99)
    if (mode === 'imagepdf') files.push(new File([jpg], number(i) + '.jpg', { type: 'image/jpeg' }))
    else {
      const doc = await PDFDocument.create({ updateMetadata: false })
      const img = await doc.embedJpg(await jpg.arrayBuffer())
      doc.addPage([560, 720]).drawImage(img, { x: 0, y: 0, width: 560, height: 720 })
      files.push(
        new File([new Uint8Array(await doc.save())], number(i) + '.pdf', {
          type: 'application/pdf',
        }),
      )
    }
    c.width = 0
  }
  return files
}
export async function inspect(files: File[], mode: Mode, signal: AbortSignal) {
  const rows: Input[] = []
  let count = 0
  for (const file of files) {
    signal.throwIfAborted()
    let pages = 1
    if (mode === 'imagepdf') {
      const c = await imageCanvas(file, 0)
      c.width = 0
    } else pages = (await open(file)).getPageCount()
    count += pages
    if (count > 100) throw Error(tooLarge)
    rows.push({ file, pages, range: '', rotate: 0 })
  }
  return rows
}
async function withPDF<T>(
  file: File,
  signal: AbortSignal,
  run: (pdf: PDFDocumentProxy) => Promise<T>,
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
  const abort = () => void task.destroy()
  signal.addEventListener('abort', abort, { once: true })
  try {
    return await run(await task.promise)
  } finally {
    signal.removeEventListener('abort', abort)
    if (!signal.aborted) await task.destroy()
  }
}
async function paint(page: PDFPageProxy, dpi: number, signal: AbortSignal) {
  const { width, height } = page.getViewport({ scale: 1 })
  const scale = Math.min(
    dpi / 72,
    2800 / Math.max(width, height),
    Math.sqrt(6000000 / (width * height)),
  )
  const viewport = page.getViewport({ scale })
  const c = canvas(viewport.width, viewport.height)
  const task = page.render({ viewport, canvas: c, background: 'white' })
  const cancel = () => task.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await task.promise
    signal.throwIfAborted()
    return { c, width, height }
  } finally {
    signal.removeEventListener('abort', cancel)
    page.cleanup()
  }
}

async function compare(
  rows: Input[],
  o: Settings,
  signal: AbortSignal,
  progress: (n: number) => void,
): Promise<Output> {
  return withPDF(rows[0].file, signal, (a) =>
    withPDF(rows[1].file, signal, async (b) => {
      const doc = await PDFDocument.create({ updateMetadata: false })
      const font = await doc.embedFont(StandardFonts.HelveticaBold)
      const caption: string[] = []
      let pngBytes = 0
      for (let page = 1; page <= Math.max(a.numPages, b.numPages); page++) {
        signal.throwIfAborted()
        progress(page)
        const first = page <= a.numPages ? await paint(await a.getPage(page), 108, signal) : null
        const last = page <= b.numPages ? await paint(await b.getPage(page), 108, signal) : null
        const w = Math.max(first?.c.width ?? 0, last?.c.width ?? 0),
          h = Math.max(first?.c.height ?? 0, last?.c.height ?? 0)
        function pixels(c?: HTMLCanvasElement) {
          const layer = canvas(w, h)
          const ctx = layer.getContext('2d')!
          if (c) {
            ctx.drawImage(c, 0, 0)
            c.width = 0
          }
          const data = ctx.getImageData(0, 0, w, h)
          layer.width = 0
          return data
        }
        const old = pixels(first?.c),
          next = pixels(last?.c)
        const changed = difference(old.data, next.data, o.threshold)
        const result = canvas(w, h)
        result.getContext('2d')!.putImageData(next, 0, 0)
        const state = !first
          ? 'Added page'
          : !last
            ? 'Removed page'
            : first.width !== last.width || first.height !== last.height
              ? 'Page size changed'
              : changed
                ? 'Changed'
                : 'Unchanged'
        caption.push(state)
        const out = doc.addPage([612, 842])
        out.drawText(page + '   /   ' + state, { font, size: 15, x: 24, y: 809 })
        out.drawText('Red: darker or new    Blue: lighter or removed    Gray: unchanged', {
          size: 10,
          x: 24,
          y: 789,
          color: rgb(0.25, 0.31, 0.38),
        })
        const layer = await encode(result, 100, true)
        if ((pngBytes += layer.size) > limit) throw Error(outputLimit)
        const png = await doc.embedPng(await layer.arrayBuffer())
        await png.embed()
        const scale = Math.min(564 / w, 738 / h)
        out.drawImage(png, { x: 24, y: 770 - scale * h, width: w * scale, height: h * scale })
        result.width = 0
      }
      return pdfResult(doc, 'comparison.pdf', caption)
    }),
  )
}
async function pdfResult(doc: PDFDocument, name: string, caption?: string[]): Promise<Output> {
  // Avoid timestamp-only differences when an unchanged report is downloaded again.
  const bytes = await doc.save()
  if (bytes.length > limit) throw Error(outputLimit)
  return {
    name,
    blob: new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
    pages: doc.getPageCount(),
    caption,
  }
}
export async function prepare(
  mode: Mode,
  rows: Input[],
  o: Settings,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  if (mode === 'pdfcompare') return [await compare(rows, o, signal, progress)]
  const outputs: Output[] = []
  const combined = await PDFDocument.create({ updateMetadata: false })
  const chunks: string[] = []
  let done = 0,
    size = 0,
    textSize = 0,
    scans = 0
  let worker: OCR | undefined
  const cancel = () => void worker?.terminate()
  signal.addEventListener('abort', cancel, { once: true })
  async function recognize(page: PDFPageProxy) {
    if (++scans > 25) throw Error('Use up to 25 OCR pages.')
    if (!worker) {
      const { createWorker, OEM } = await import('tesseract.js')
      signal.throwIfAborted()
      worker = await createWorker(
        o.language === 'eng' ? 'eng' : [o.language, 'eng'],
        OEM.LSTM_ONLY,
        {
          workerPath: '/ocr/worker.min.js',
          langPath: '/ocr',
          corePath: '/ocr',
          workerBlobURL: false,
          cacheMethod: 'none',
          errorHandler: () => {},
        },
      )
      signal.throwIfAborted()
    }
    const engine = worker
    async function readAt(dpi: number) {
      const { c } = await paint(page, dpi, signal)
      try {
        const { data } = await engine.recognize(c)
        return { text: data.text, confidence: data.confidence }
      } finally {
        c.width = 0
      }
    }
    if (o.language !== 'chi_sim') return (await readAt(200)).text
    // Avoid enlarging large Han glyphs. Retry small or unclear print at a higher resolution.
    let result = await readAt(144)
    if ((!result.text.trim() || result.confidence < 90) && !signal.aborted) {
      const retry = await readAt(200)
      if (retry.text.trim() && (!result.text.trim() || retry.confidence > result.confidence))
        result = retry
    }
    return result.text.replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu, '$1')
  }
  try {
    for (const [i, row] of rows.entries()) {
      signal.throwIfAborted()
      const selected = selection(row.range, row.pages)
      if (mode === 'mergepdf') {
        const src = await open(row.file)
        for (const page of await combined.copyPages(src, selected)) {
          progress(++done)
          signal.throwIfAborted()
          if (
            page.node.lookupMaybe(PDFName.of('Annots'), PDFArray)?.size() ||
            page.node.has(PDFName.of('AA'))
          )
            throw Error('Use pages without annotations or links.')
          const { x, y, width, height } = page.getCropBox()
          const inset = o.crop / 100
          if (inset)
            page.setCropBox(
              x + width * inset,
              y + height * inset,
              width * (1 - 2 * inset),
              height * (1 - 2 * inset),
            )
          page.setRotation(degrees((page.getRotation().angle + row.rotate) % 360))
          combined.addPage(page)
        }
      } else if (mode === 'imagepdf') {
        progress(++done)
        const c = await imageCanvas(row.file, row.rotate)
        const jpg = await encode(c, o.quality)
        const pos = placement(c.width, c.height, o)
        c.width = 0
        const image = await combined.embedJpg(await jpg.arrayBuffer())
        combined.addPage([pos.width, pos.height]).drawImage(image, pos.draw)
      } else
        await withPDF(row.file, signal, async (pdf) => {
          const reduced = await PDFDocument.create({ updateMetadata: false })
          for (const n of selected) {
            progress(++done)
            signal.throwIfAborted()
            const page = await pdf.getPage(n + 1)
            if (mode === 'pdftext') {
              let text = ''
              if (o.ocr !== 'always') {
                const content = await page.getTextContent()
                for (const item of content.items)
                  if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ')
              }
              if (o.ocr === 'always' || (!text.trim() && o.ocr === 'auto'))
                text = await recognize(page)
              page.cleanup()
              if ((textSize += text.trim().length) > 2000000) throw Error(outputLimit)
              const heading = number(i) + ' / ' + (n + 1)
              const escaped = text.trim().replace(/[\\\x60*_{}[\]()#+.!<>|~-]/g, '\\$&')
              chunks.push(
                o.markdown
                  ? '## ' + heading + '\n\n' + escaped
                  : '--- ' + heading + ' ---\n' + text.trim(),
              )
              continue
            }
            const { c, width, height } = await paint(page, o.dpi, signal)
            const png = mode === 'pdfimages' && o.format === 'png'
            const blob = await encode(c, o.quality, png)
            c.width = 0
            if ((size += blob.size) > limit) throw Error(outputLimit)
            if (mode === 'pdfimages')
              outputs.push({
                name: number(i) + '-page-' + number(n) + '.' + o.format,
                blob,
                pages: 1,
              })
            else {
              const image = await reduced.embedJpg(await blob.arrayBuffer())
              reduced.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height })
            }
          }
          if (mode === 'compresspdf')
            outputs.push(await pdfResult(reduced, number(i) + '-compressed.pdf'))
        })
    }
    signal.throwIfAborted()
    if (mode === 'mergepdf' || mode === 'imagepdf')
      outputs.push(await pdfResult(combined, 'combined.pdf'))
    if (mode === 'pdftext') {
      if (!textSize) throw Error('No text found. Try OCR.')
      const content = chunks.join('\n\n')
      if (content.length > 2000000) throw Error(outputLimit)
      outputs.push({
        name: o.markdown ? 'pages.md' : 'pages.txt',
        pages: done,
        blob: new Blob([content], { type: 'text/plain;charset=utf-8' }),
      })
    }
    return outputs
  } finally {
    signal.removeEventListener('abort', cancel)
    void worker?.terminate()
  }
}
export async function bundle(outputs: Output[]) {
  if (outputs.length === 1) return outputs[0]
  const files: Record<string, Uint8Array> = {}
  for (const o of outputs) files[o.name] = new Uint8Array(await o.blob.arrayBuffer())
  const bytes = zipSync(files, { level: 0 })
  return {
    name: 'results.zip',
    blob: new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
  }
}
