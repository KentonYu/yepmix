import { getDocument, type PDFPageProxy } from 'pdfjs-dist'
import './stampPreview'
import { detect, validateGrids, tooLarge, type Fragment, type Grid } from './pdfTables'
import { limits } from './stamp'
import type { Worker as OcrWorker } from 'tesseract.js'

async function wordsOf(page: PDFPageProxy) {
  const content = await page.getTextContent()
  const words: Fragment[] = []
  if (content.items.length > 40000) throw Error(tooLarge)
  const directions = new Map<number, Fragment[]>()
  let count = 0
  for (const w of content.items) {
    if (!('str' in w) || !w.str.trim()) continue
    count += w.str.length
    if (count > 500000) throw Error(tooLarge)
    const [a, b, , , x, y] = w.transform
    const q = (Math.round(Math.atan2(b, a) / (Math.PI / 2)) + 4) % 4
    const height = Math.max(1, w.height || Math.hypot(a, b))
    const items = directions.get(q) ?? []
    items.push({ x: [x, y, -x, -y][q], y: [-y, x, y, -x][q], height, width: w.width, text: w.str })
    directions.set(q, items)
  }
  // Page rotation affects the display but not the text's reading direction.
  for (const items of directions.values()) {
    if (items.length > words.length) {
      words.length = 0
      words.push(...items)
    }
  }
  return words
}

async function scan(page: PDFPageProxy, worker: OcrWorker, signal: AbortSignal) {
  const v = page.getViewport({ scale: 1 })
  const scale = Math.min(
    3,
    3200 / Math.max(v.width, v.height),
    Math.sqrt(5000000 / (v.width * v.height)),
  )
  const viewport = page.getViewport({ scale })
  const c = document.createElement('canvas')
  c.width = Math.ceil(viewport.width)
  c.height = Math.ceil(viewport.height)
  try {
    await page.render({ canvas: c, viewport }).promise
    signal.throwIfAborted()
    const { data } = await worker.recognize(c, {}, { blocks: true, text: false })
    const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
    return lines.flatMap((l) =>
      l.words.map(({ text, bbox: b }) => ({
        text,
        x: b.x0,
        y: (b.y0 + b.y1) / 2,
        height: b.y1 - b.y0,
        width: b.x1 - b.x0,
      })),
    )
  } finally {
    c.width = 0
  }
}
export type Skipped = { source: number; page: number }
export async function readTables(
  files: File[],
  language: string,
  spacing: number,
  signal: AbortSignal,
  progress: (file: number, page: number, total: number, ocr: boolean) => void,
) {
  limits(files)
  let scanned = 0,
    total = 0
  const skipped: Skipped[] = [],
    grids: Grid[] = []
  let worker: OcrWorker | undefined
  async function getOCR() {
    if (worker) return worker
    const { createWorker, OEM, PSM } = await import('tesseract.js')
    signal.throwIfAborted()
    worker = await createWorker(language === 'eng' ? 'eng' : [language, 'eng'], OEM.LSTM_ONLY, {
      workerPath: '/ocr/worker.min.js',
      langPath: '/ocr',
      corePath: '/ocr',
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: () => {},
    })
    signal.throwIfAborted()
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '300' })
    return worker
  }
  const cancel = () => {
    void worker?.terminate()
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    for (const [source, file] of files.entries()) {
      progress(source, 0, 0, false)
      const data = await file.arrayBuffer()
      signal.throwIfAborted()
      const task = getDocument({
        data,
        useWasm: false,
        useWorkerFetch: false,
        enableXfa: false,
        maxImageSize: 32000000,
      })
      const stop = () => {
        void task.destroy()
      }
      signal.addEventListener('abort', stop, { once: true })
      try {
        const pdf = await task.promise.catch(() => {
          throw Error('This file is unreadable or password protected.')
        })
        total += pdf.numPages
        if (total > 300) throw Error('Use up to 300 PDF pages in total.')
        for (let page = 0; page < pdf.numPages; page++) {
          signal.throwIfAborted()
          progress(source, page + 1, pdf.numPages, false)
          const v = await pdf.getPage(page + 1)
          try {
            const words = await wordsOf(v)
            let tables = detect(words, spacing),
              ocr = false
            if (!tables.length && language && scanned < 10) {
              progress(source, page + 1, pdf.numPages, true)
              scanned++
              ocr = true
              const engine = await getOCR()
              signal.throwIfAborted()
              tables = detect(await scan(v, engine, signal), spacing)
            }
            if (!tables.length) skipped.push({ source, page })
            for (const rows of tables)
              grids.push({ source, page, rows, ocr, include: true, skip: [] })
            if (
              grids.length > 300 ||
              grids.reduce((n, g) => n + g.rows.length * g.rows[0].length, 0) > 200000
            )
              throw Error(tooLarge)
          } finally {
            v.cleanup()
          }
        }
      } finally {
        signal.removeEventListener('abort', stop)
        if (!signal.aborted) await task.destroy()
      }
    }
    validateGrids(grids)
    return { grids, skipped, scanned, total }
  } finally {
    signal.removeEventListener('abort', cancel)
    await worker?.terminate()
  }
}
