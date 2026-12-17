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
