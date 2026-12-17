import JsBarcode from 'jsbarcode'
import { check } from './data.js'

const rules = {
  CODE128: /^[\x20-\x7e]{1,48}$/,
  CODE39: /^[A-Z0-9 .$/+%-]{1,48}$/,
  EAN13: /^\d{13}$/,
  EAN8: /^\d{8}$/,
  UPC: /^\d{12}$/,
  UPCE: /^[01]\d{7}$/,
  ITF: /^(?:\d{2}){1,24}$/,
  ITF14: /^\d{14}$/,
  codabar: /^(?:[A-D][\d$:/.+-]{1,44}[A-D]|[\d$:/.+-]{1,44})$/,
  POSTNET: /^(?:\d{5}|\d{9}|\d{11})$/,
}
export function encode(value, format) {
  check(Object.hasOwn(rules, format) && rules[format].test(value), 'Invalid length or characters')
  if (format === 'POSTNET') {
    // 1 is a full bar, 2 a short bar. Include the check digit and frame bars.
    const patterns = [
      '11222',
      '22211',
      '22121',
      '22112',
      '21221',
      '21212',
      '21122',
      '12221',
      '12212',
      '12122',
    ]
    const checksum = (10 - ([...value].reduce((s, d) => s + Number(d), 0) % 10)) % 10
    return [...('1' + [...(value + checksum)].map((d) => patterns[d]).join('') + '1')].join('00')
  }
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
  for (const run of bits.matchAll(/1+|2/g))
    draw(run.index + 12, run[0].length, run[0] === '2' ? 0.4 : 1)
}
export function svg({ value, bits }, scale = 3) {
  const w = bits.length + 24
  let bars = ''
  rectangles(
    bits,
    (x, width, f) =>
      (bars +=
        '<rect x="' +
        x +
        '" width="' +
        width +
        '" y="' +
        (47 - 42 * f) +
        '" height="' +
        42 * f +
        '"/>'),
  )
  const text = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    w +
    ' 64" width="' +
    w * scale +
    '" height="' +
    64 * scale +
    '"><rect width="100%" height="100%" fill="white"/>' +
    bars +
    '<text xml:space="preserve" x="50%" y="59" font-family="monospace" text-anchor="middle" font-size="10">' +
    text +
    '</text></svg>'
  )
}
export async function png(label, scale) {
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(label, scale))
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  canvas.getContext('2d').drawImage(img, 0, 0)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  canvas.width = 0
  check(blob, 'Download failed. Try again.')
  return blob
}
export function sheet(labels, paper) {
  const mm = 72 / 25.4
  const cols = labels.some((l) => l.bits.length > 180) ? 1 : 2
  // [sheet width, height, columns, rows, origin X/Y, pitch X/Y, cell W/H], in points.
  if (paper === '5160') return [612, 792, 3, 10, 13.5, 36, 198, 72, 189, 72]
  if (paper === 'L7160')
    return [
      210 * mm,
      297 * mm,
      3,
      7,
      7.2 * mm,
      15.15 * mm,
      66 * mm,
      38.1 * mm,
      63.5 * mm,
      38.1 * mm,
    ]
  if (paper === 'thermal' || paper === 'large') {
    const w = paper === 'thermal' ? 144 : 288
    return [w, w / 2, 1, 1, 0, 0, w, w / 2, w, w / 2]
  }
  const [w, h] = paper === 'Letter' ? [612, 792] : [210 * mm, 297 * mm]
  return [w, h, cols, 8, 24, 24, (w - 48) / cols, (h - 48) / 8, (w - 48) / cols, (h - 48) / 8]
}
export async function pdf(labels, paper) {
  const { PDFDocument, StandardFonts } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Courier)
  const [w, h, cols, rows, left, top, dx, dy, width, height] = sheet(labels, paper)
  let page,
    i = 0
  for (const { value, bits, count } of labels) {
    const unit = (width - 8) / (bits.length + 24)
    const size = Math.min(10, (width - 12) / font.widthOfTextAtSize(value, 1))
    check(unit >= 0.5, 'Choose a wider label for long codes.')
    for (let j = 0; j < count; j++, i++) {
      if (i % (cols * rows) === 0) page = doc.addPage([w, h])
      const x = left + (i % cols) * dx
      const y = h - top - (Math.floor(i / cols) % rows) * dy - height
      rectangles(bits, (start, length, f) =>
        page.drawRectangle({
          x: x + 4 + unit * start,
          y: y + 22,
          width: length * unit,
          height: (height - 30) * f,
        }),
      )
      page.drawText(value, {
        x: x + (width - font.widthOfTextAtSize(value, size)) / 2,
        y: y + 8,
        size,
        font,
      })
    }
  }
  return doc.save()
}
