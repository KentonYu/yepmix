import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
export async function examples() {
  const files: File[] = []
  for (const month of ['March', 'April']) {
    const doc = await PDFDocument.create()
    const bold = await doc.embedFont(StandardFonts.HelveticaBold)
    for (let n = 0; n < (month === 'March' ? 2 : 1); n++) {
      const page = doc.addPage([540, 580])
      page.drawText('STUDIO NORTH', {
        x: 32,
        y: 530,
        font: bold,
        size: 13,
        color: rgb(0.08, 0.4, 0.38),
      })
      page.drawText(month + ' purchases', { x: 32, y: 470, size: 24, font: bold })
      const start = month === 'March' ? n * 4 : 8
      const matrix = [
        ['Code', 'Description', 'Qty', 'Amount'],
        ...['Folder', 'Ink cartridge', 'Pen set', 'Notebooks'].map((name, i) => [
          String(start + i + 1).padStart(5, '0'),
          name,
          String(i + 1),
          ['4.80', '36.00', '19.50', '1,240.00'][i],
        ]),
      ]
      for (const [i, row] of matrix.entries()) {
        const y = 393 - i * 38
        page.drawLine({
          start: { x: 32, y: y + 24 },
          end: { x: 508, y: y + 24 },
          thickness: 0.8,
          color: rgb(0.82, 0.85, 0.89),
        })
        row.forEach((s, j) =>
          page.drawText(s, { x: [32, 144, 341, 427][j], y, size: 13, font: i ? undefined : bold }),
        )
      }
      page.drawText('Page ' + (n + 1), { x: 32, y: 38, size: 10 })
    }
    files.push(
      new File([new Uint8Array(await doc.save())], month + '.pdf', { type: 'application/pdf' }),
    )
  }
  return files
}
export async function financeExamples(mode: 'invoice' | 'bank') {
  const files: File[] = []
  for (let i = 0; i < 2; i++) {
    const doc = await PDFDocument.create()
    const bold = await doc.embedFont(StandardFonts.HelveticaBold)
    const page = doc.addPage([550, 540])
    const ink = rgb(0.09, 0.22, 0.26)
    const text = (s: string, x: number, y: number, size = 12, strong = false) =>
      page.drawText(s, { x, y, size, font: strong ? bold : undefined, color: ink })
    const line = (y: number) =>
      page.drawLine({
        start: { x: 30, y },
        end: { x: 520, y },
        thickness: 0.7,
        color: rgb(0.78, 0.85, 0.85),
      })
    text(mode === 'invoice' ? 'Invoice' : 'Account statement', 30, 475, 25, true)
    line(445)
    if (mode === 'invoice') {
      const rows = [
        ['Supplier', i ? 'West Paper Co.' : 'Studio North'],
        ['Invoice number', 'INV-00' + (i + 1)],
        ['Invoice date', '2026-04-0' + (i + 1)],
        ['Currency', 'USD'],
        ['Subtotal', i ? '80.00' : '1,200.00'],
        ['Tax', i ? '4.00' : '60.00'],
        ['Total', i ? '84.00' : '1,260.00'],
      ]
      rows.forEach(([k, v], n) => {
        text(k, 32, 400 - 45 * n, 13, true)
        text(v, 308, 400 - 45 * n, 14)
        line(385 - 45 * n)
      })
    } else {
      const month = i ? '04' : '03'
      const rows = [
        ['Date', 'Description', 'Debit', 'Credit', 'Balance'],
        ['2026-' + month + '-02', 'Transfer', '', '500.00', '1,500.00'],
        ['2026-' + month + '-04', 'Office supplies', '25.00', '', '1,475.00'],
        ['2026-' + month + '-11', 'Rent', '475.00', '', '1,000.00'],
      ]
      rows.forEach((r, n) => {
        r.forEach((v, j) => {
          if (v) text(v, [32, 141, 284, 368, 451][j], 400 - n * 43, 12, !n)
        })
        line(384 - n * 43)
      })
    }
    files.push(
      new File([new Uint8Array(await doc.save())], mode + '-' + (i + 1) + '.pdf', {
        type: 'application/pdf',
      }),
    )
  }
  return files
}
