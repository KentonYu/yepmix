import JsBarcode from 'jsbarcode'
import { check } from './data.js'

export function encode(value, format) {
  check(
    format === 'CODE128'
      ? /^[\x20-\x7e]{1,48}$/.test(value)
      : new RegExp('^[0-9]{' + (format === 'UPC' ? 12 : 13) + '}$').test(value),
    'Invalid length or characters',
  )
  const result = {}
  JsBarcode(result, value, { format, flat: true, displayValue: false })
  return result.encodings.map((e) => e.data).join('')
}
export function labels(t, col, opts) {
  const labels = [],
    bad = []
  let total = 0
  for (const [i, row] of t.rows.entries()) {
    const value = row[col].trim()
    const count = opts.quantity == null ? 1 : Number(row[opts.quantity])
    try {
      check(Number.isInteger(count) && count > 0, 'Use a positive whole quantity')
      const bits = encode(value, opts.format || 'CODE128')
      labels.push({ value, bits, count })
      total += count
    } catch (e) {
      bad.push([String(i + 2), value, e.message || 'Invalid check digit'])
    }
  }
  check(total <= 2000, 'Reduce the batch to 2,000 labels or fewer.')
  return { labels, bad, total }
}
function rectangles(bits, draw) {
  for (const run of bits.matchAll(/1+/g)) draw(run.index + 12, run[0].length)
}
export function svg({ value, bits }) {
  const w = bits.length + 24
  let bars = ''
  rectangles(
    bits,
    (x, width) => (bars += '<rect x="' + x + '" width="' + width + '" y="5" height="42"/>'),
  )
  const text = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    w +
    ' 64" width="' +
    w * 3 +
    '" height="192"><rect width="100%" height="100%" fill="white"/>' +
    bars +
    '<text xml:space="preserve" x="50%" y="59" font-family="monospace" text-anchor="middle" font-size="10">' +
    text +
    '</text></svg>'
  )
}
export async function pdf(labels, paper) {
  const { PDFDocument, StandardFonts, PageSizes } = await import('pdf-lib')
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Courier)
  const [w, h] = PageSizes[paper]
  const cols = Math.max(...labels.map((l) => l.bits.length)) > 180 ? 1 : 2
  const width = (w - 48) / cols,
    height = (h - 48) / 8
  let page,
    i = 0
  for (const { value, bits, count } of labels) {
    const unit = width / (bits.length + 24)
    for (let j = 0; j < count; j++, i++) {
      if (i % (cols * 8) === 0) page = doc.addPage([w, h])
      const x = 24 + (i % cols) * width,
        y = h - 24 - (1 + (Math.floor(i / cols) % 8)) * height
      rectangles(bits, (start, length) =>
        page.drawRectangle({
          x: x + unit * start,
          y: y + 24,
          width: length * unit,
          height: height - 34,
        }),
      )
      page.drawText(value, {
        x: x + (width - font.widthOfTextAtSize(value, 10)) / 2,
        y: y + 10,
        size: 10,
        font,
      })
    }
  }
  return doc.save()
}
