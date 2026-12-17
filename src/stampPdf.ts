import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  StandardFonts,
  degrees,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  type PDFPage,
} from 'pdf-lib'
import { archive, splitSample } from './splitExport.ts'
import { zipSync } from 'fflate'
import { csv } from './data.js'
import { numberAt, limits, type Job, type JobMessage, type Result, type Settings } from './stamp.ts'

export async function open(file: File) {
  try {
    const doc = await PDFDocument.load(await file.arrayBuffer(), {
      updateMetadata: false,
      throwOnInvalidObject: true,
    })
    if (!doc.getPageCount()) throw Error()
    const name = PDFName.of
    if (
      doc.catalog.has(name('AcroForm')) ||
      doc.catalog.has(name('Perms')) ||
      doc.context
        .enumerateIndirectObjects()
        .some(
          ([, v]) =>
            v instanceof PDFDict &&
            (v.has(name('ByteRange')) ||
              v.get(name('Type')) === name('Sig') ||
              v.get(name('FT')) === name('Sig')),
        )
    )
      throw Error('forms')
    return doc
  } catch (e) {
    if (e instanceof Error && e.message === 'forms')
      throw Error('Use an unsigned PDF without form fields.')
    throw Error('This file is unreadable or password protected.')
  }
}
// Convert visible page coordinates (bottom left, after rotation) to PDF user space.
export function frame(page: PDFPage) {
  const a = page.getCropBox(),
    b = page.getMediaBox()
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.width, b.x + b.width) - x
  const h = Math.min(a.y + a.height, b.y + b.height) - y
  const rot = ((page.getRotation().angle % 360) + 360) % 360
  if (!(w >= 72 && h >= 72 && w <= 14400 && h <= 14400) || rot % 90 !== 0)
    throw Error('Unsupported page size or rotation.')
  const matrix =
    rot === 90
      ? concatTransformationMatrix(0, 1, -1, 0, x + w, y)
      : rot === 180
        ? concatTransformationMatrix(-1, 0, 0, -1, x + w, y + h)
        : rot === 270
          ? concatTransformationMatrix(0, -1, 1, 0, x, y + h)
          : concatTransformationMatrix(1, 0, 0, 1, x, y)
  return { matrix, width: rot % 180 ? h : w, height: rot % 180 ? w : h }
}
export async function stamp(job: Job, o: Settings, image?: Uint8Array, only?: number) {
  const doc = await open(job.file)
  const font = await doc.embedFont(StandardFonts.HelveticaBold)
  const mark = image ? await doc.embedPng(image) : null
  for (const [index, page] of doc.getPages().entries()) {
    if (only !== undefined && index !== only) continue
    const { matrix, width: w, height: h } = frame(page)
    // pdf-lib appends streams in place. Two pages can refer to the same Contents array.
    const contents = page.node.Contents()
    if (contents instanceof PDFArray) page.node.set(PDFName.Contents, contents.clone())
    page.pushOperators(pushGraphicsState(), matrix)
    if (mark) {
      const angle = (o.angle * Math.PI) / 180,
        c = Math.cos(angle),
        s = Math.sin(angle)
      const scale =
        (o.size / 100) *
        Math.min(w / (mark.width * c + mark.height * s), h / (mark.height * c + mark.width * s))
      const width = mark.width * scale,
        height = mark.height * scale
      page.drawImage(mark, {
        x: (w - width * c + height * s) / 2,
        y: (h - width * s - height * c) / 2,
        width,
        height,
        rotate: degrees(o.angle),
        opacity: o.opacity / 100,
      })
    }
    const text = numberAt(o, job.offset, index, job.pages)
    if (text) {
      const margin = Math.min(21, w * 0.055, h * 0.055)
      const measured = Array.from(text).reduce((n, ch) => n + font.widthOfTextAtSize(ch, 1), 0)
      const size = Math.min(11, (w - 2 * margin) / measured, h / 9)
      if (size < 6) throw Error('Number too wide for this page. Shorten the prefix.')
      const width = measured * size
      const x = o.position.endsWith('right')
        ? w - margin - width
        : o.position.endsWith('left')
          ? margin
          : (w - width) / 2
      const y = o.position.startsWith('Top') ? h - margin - size : margin
      page.drawText(text, { x, y, size, font, color: rgb(0.07, 0.11, 0.17) })
    }
    page.pushOperators(popGraphicsState())
  }
  return new Uint8Array(await doc.save({ updateFieldAppearances: false }))
}
export async function samples() {
  const files: File[] = []
  for (const [i, count] of [2, 1].entries()) {
    const doc = await PDFDocument.create()
    const bold = await doc.embedFont(StandardFonts.HelveticaBold)
    for (let n = 0; n < count; n++) {
      const p = doc.addPage([510, 660])
      p.drawText('OAK  /  STUDIO', {
        x: 40,
        y: 600,
        size: 15,
        font: bold,
        color: rgb(0.08, 0.42, 0.39),
      })
      p.drawText('Quote  ' + (1041 + i), { x: 40, y: 536, size: 31, font: bold })
      p.drawText('Office supplies     /     ' + (n + 1) + ' of ' + count, {
        x: 40,
        y: 503,
        size: 13,
      })
      for (const [r, v] of [
        'Item',
        'Linen journal',
        'Pencil case',
        'Document tray',
        'Total',
      ].entries()) {
        const y = 440 - r * 55
        p.drawLine({
          start: { x: 40, y: y + 24 },
          end: { x: 470, y: y + 24 },
          thickness: 1,
          color: rgb(0.8, 0.83, 0.86),
        })
        p.drawText(v, { x: 40, y, size: 14, font: r === 0 || r === 4 ? bold : undefined })
        p.drawText(['USD', '24.00', '12.00', '30.00', '66.00'][r], {
          x: 405,
          y,
          size: 14,
          font: bold,
        })
      }
      p.drawText('Sample document', { x: 40, y: 74, size: 12 })
    }
    files.push(
      new File([new Uint8Array(await doc.save())], 'Quote-' + (1041 + i) + '.pdf', {
        type: 'application/pdf',
      }),
    )
  }
  return files
}
export async function processJob(
  m: JobMessage,
  progress: (index: number) => void,
): Promise<Result> {
  if (m.action === 'partition') return archive(m, progress, open)
  if (m.action !== 'stamp') {
    const files =
      m.action === 'sample'
        ? await samples()
        : m.action === 'split-sample'
          ? await splitSample()
          : m.files
    limits(files)
    const entries = []
    let total = 0
    for (const [i, file] of files.entries()) {
      progress(i)
      const doc = await open(file),
        pages = doc.getPageCount()
      total += pages
      if (total > 1000) throw Error('Use up to 1,000 pages in total.')
      for (const page of doc.getPages()) frame(page)
      entries.push({ file, pages })
    }
    return { entries }
  }
  const parts: Record<string, Uint8Array> = {}
  let size = 0
  for (const [i, job] of m.jobs.entries()) {
    progress(i)
    const bytes = await stamp(job, m.opts, m.image, m.page)
    if (m.jobs.length === 1) return { bytes, name: job.name }
    size += bytes.length
    if (size > 160 * 1024 * 1024) throw Error('Output too large. Try fewer files.')
    parts[job.name] = bytes
  }
  const index = csv({
    head: ['Source', 'Output', 'Pages', 'First', 'Last'],
    rows: m.jobs.map((j) => [j.file.name, j.name, String(j.pages), j.first, j.last]),
  })
  parts['index.csv'] = new TextEncoder().encode(index)
  return { bytes: new Uint8Array(zipSync(parts, { level: 0 })), name: 'marked-pdfs.zip' }
}
