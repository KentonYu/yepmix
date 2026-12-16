import { box, canvas, context, render, type Box, type Mask, type Source } from './redaction.ts'
import type { Line } from 'tesseract.js'

// Mask the whole line so OCR splitting a phone number or ID into several words
// cannot leave part of the matched line behind. Do not retain recognized text.
export function sensitiveLine(text: string) {
  const line = text.normalize('NFKC').replace(/\s+/g, '')
  return (
    /[^@]+@[^@]+[.。][^@]+/u.test(line) ||
    /(?:\d[.()\-–—/+]*){7}/u.test(line) ||
    /(?:passport|IBAN|SSN|身份证|護照|护照|マイナンバー)[:：#-]?[A-Z0-9-]{4,}/iu.test(line)
  )
}
export function regions(
  lines: Pick<Line, 'text' | 'bbox'>[],
  w: number,
  h: number,
  sx: number,
  sy: number,
  all: boolean,
) {
  return lines
    .filter((l) => l.text.trim() && (all || sensitiveLine(l.text)))
    .map(({ bbox: b }) => {
      const pad = Math.max(3, (b.y1 - b.y0) * 0.25)
      return box(
        { x: Math.max(0, (b.x0 - pad) / sx), y: Math.max(0, (b.y0 - pad) / sy) },
        { x: Math.min(w, (b.x1 + pad) / sx), y: Math.min(h, (b.y1 + pad) / sy) },
      )
    })
}
export async function scanImages(
  items: { source: Source; masks: Mask[] }[],
  language: string,
  all: boolean,
  progress: (n: number, pct: number) => void,
  signal: AbortSignal,
) {
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  signal.throwIfAborted()
  let index = 0
  const worker = await createWorker(language === 'eng' ? 'eng' : [language, 'eng'], OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js',
    langPath: '/ocr',
    corePath: '/ocr',
    workerBlobURL: false,
    cacheMethod: 'none',
    errorHandler: () => {},
    logger: (e) => {
      if (e.status === 'recognizing text' && !signal.aborted)
        progress(index, Math.round(e.progress * 100))
    },
  })
  try {
    signal.throwIfAborted()
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '300' })
    const results: Box[][] = []
    for (const { source, masks } of items) {
      signal.throwIfAborted()
      progress(index, 0)
      const { width: w, height: h } = source
      const scale = Math.min(2, 3200 / Math.max(w, h), Math.sqrt(5_000_000 / (w * h)))
      const input = canvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
      const original = render(source, masks)
      context(input).drawImage(original, 0, 0, input.width, input.height)
      original.width = 0
      const { data } = await worker.recognize(input, {}, { blocks: true, text: false })
      const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
      results.push(regions(lines, w, h, input.width / w, input.height / h, all))
      input.width = 0
      index++
    }
    return results
  } finally {
    await worker.terminate()
  }
}
