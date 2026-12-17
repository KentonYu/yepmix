import { PDFDict, PDFDocument, PDFName, StandardFonts, rgb } from 'pdf-lib'
import { zipSync } from 'fflate'
import { csv } from './data.js'
import { limits, type Result } from './stamp.ts'
import type { Part } from './pdfParts.ts'
export type SplitJob = { action: 'partition'; files: File[]; parts: Part[] }

export async function splitSample() {
  const doc = await PDFDocument.create()
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  for (const [i, id] of ['INV-1041', 'INV-1041', 'INV-1042', 'INV-1043'].entries()) {
    const p = doc.addPage([480, 620])
    const text = (value: string, y: number, size = 13, x = 36, strong = false) =>
      p.drawText(value, {
        x,
        y,
        size,
        font: strong ? bold : undefined,
        color: rgb(0.08, 0.18, 0.23),
      })
    text('STUDIO NORTH', 558, 16, 36, true)
    text('Invoice # ' + id, 488, 23, 36, true)
    text('Order: PO-00' + (i < 2 ? 12 : i + 11), 458)
    text('Page ' + (i === 1 ? 2 : 1) + ' / ' + (i < 2 ? 2 : 1), 558, 11, 368)
    for (const [r, s] of [
      'Description',
      i === 1 ? 'Shipping' : 'Office furniture',
      'Total',
    ].entries()) {
      const y = 380 - 60 * r
      p.drawLine({
        start: { x: 36, y: y + 26 },
        end: { x: 444, y: y + 26 },
        thickness: 1,
        color: rgb(0.8, 0.84, 0.87),
      })
      text(s, y, 14, 36, r !== 1)
      text(r === 0 ? 'USD' : i === 1 ? '19.00' : '245.00', y, 14, 385, r !== 1)
    }
    text('Sample document', 60)
  }
  return [new File([new Uint8Array(await doc.save())], 'Invoices.pdf', { type: 'application/pdf' })]
}

function preparePages(doc: PDFDocument) {
  const n = PDFName.of
  for (const page of doc.getPages()) {
    // A link destination can reference another page, including its entire content.
    // Remove links, and stop on visual annotations rather than lose review marks.
    const annotations = page.node.Annots()
    if (annotations) {
      for (let i = 0; i < annotations.size(); i++) {
        const a = annotations.lookup(i)
        if (!(a instanceof PDFDict) || a.get(n('Subtype')) !== n('Link'))
          throw Error('Remove page annotations before splitting or choose Rename only.')
      }
    }
    for (const k of ['Annots', 'AA', 'B', 'PresSteps', 'Metadata', 'PieceInfo', 'Thumb'])
      page.node.delete(n(k))
  }
}

export async function archive(
  m: SplitJob,
  progress: (index: number) => void,
  open: (file: File) => Promise<PDFDocument>,
): Promise<Result> {
  limits(m.files)
  const output: Record<string, Uint8Array> = Object.create(null)
  const rows: string[][] = []
  let size = 0
  for (const [source, file] of m.files.entries()) {
    progress(source)
    const doc = await open(file)
    const parts = m.parts.filter((p) => p.source === source)
    if (parts.length > 1) preparePages(doc)
    let next = 0
    for (const { from, to, name } of parts) {
      if (
        from !== next ||
        to < from ||
        to >= doc.getPageCount() ||
        output[name] ||
        /[\\/]/.test(name)
      )
        throw Error('Could not process the PDF.')
      next = to + 1
      if (parts.length === 1) output[name] = new Uint8Array(await file.arrayBuffer())
      else {
        const split = await PDFDocument.create()
        const pages = await split.copyPages(
          doc,
          Array.from({ length: to - from + 1 }, (_, i) => i + from),
        )
        for (const page of pages) split.addPage(page)
        output[name] = await split.save()
      }
      size += output[name].byteLength
      if (size > 160 * 1024 * 1024) throw Error('Output too large. Try fewer files.')
      rows.push([file.name, String(from + 1), String(to + 1), name])
    }
    if (next !== doc.getPageCount()) throw Error('Could not process the PDF.')
  }
  output['index.csv'] = new TextEncoder().encode(
    csv({ head: ['Source', 'First page', 'Last page', 'Output'], rows }),
  )
  return { bytes: new Uint8Array(zipSync(output, { level: 0 })), name: 'organized-pdfs.zip' }
}
