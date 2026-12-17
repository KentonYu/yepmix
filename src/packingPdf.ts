import { PDFDocument, rgb } from 'pdf-lib'
import { writer } from './addressPdf.ts'
import type { Plan } from './packingPages.ts'
export async function packingPDF({ pages, pad }: Plan) {
  const doc = await PDFDocument.create()
  const text = await writer(doc)
  for (const [index, p] of pages.entries()) {
    const page = doc.addPage([p.w, p.h])
    for (const y of p.rules)
      page.drawLine({
        start: { x: pad, y: p.h - y },
        end: { x: p.w - pad, y: p.h - y },
        thickness: 0.6,
        color: rgb(0.7, 0.74, 0.79),
      })
    for (const y of p.boxes)
      page.drawRectangle({
        x: pad,
        y: p.h - y - 10,
        width: 10,
        height: 10,
        borderWidth: 0.85,
        borderColor: rgb(0.3, 0.34, 0.4),
      })
    for (const line of p.lines) await text(page, line, line.x, p.h - line.y)
    if (index % 10 === 9) await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return new Uint8Array(await doc.save())
}
