import {
  PDFDocument,
  PDFDict,
  PDFName,
  PDFTextField,
  PDFCheckBox,
  PDFRadioGroup,
  PDFOptionList,
  PDFDropdown,
  rgb,
  StandardFonts,
} from 'pdf-lib'
import { writer, fontMeasure } from './addressPdf.ts'
import type { FormField, Bill, Settings } from './documentRows.ts'

export const unsupported = 'Use an unsigned AcroForm with text, checkbox or choice fields.'
async function open(data: Uint8Array) {
  const doc = await PDFDocument.load(data, { updateMetadata: false, throwOnInvalidObject: true })
  const name = PDFName.of
  const acro = doc.catalog.lookupMaybe(name('AcroForm'), PDFDict)
  if (
    !acro ||
    acro.has(name('XFA')) ||
    doc.catalog.has(name('Perms')) ||
    doc.context
      .enumerateIndirectObjects()
      .some(
        ([, v]) =>
          v instanceof PDFDict &&
          (v.has(name('ByteRange')) ||
            v.get(name('FT')) === name('Sig') ||
            v.get(name('S')) === name('JavaScript')),
      )
  )
    throw Error(unsupported)
  return doc
}
export async function inspect(data: Uint8Array) {
  try {
    const doc = await open(data)
    const fields = doc
      .getForm()
      .getFields()
      .map((field): FormField => {
        const config = { name: field.getName(), required: field.isRequired() }
        if (field instanceof PDFTextField && !field.isPassword())
          return { ...config, type: 'text', max: field.getMaxLength() }
        if (field instanceof PDFCheckBox) return { ...config, type: 'check' }
        if (
          field instanceof PDFRadioGroup ||
          field instanceof PDFDropdown ||
          field instanceof PDFOptionList
        )
          return { ...config, type: 'choice', options: field.getOptions() }
        throw Error(unsupported)
      })
    if (
      !fields.length ||
      fields.length > 100 ||
      doc.getPageCount() > 25 ||
      new Set(fields.map((f) => f.name)).size !== fields.length
    )
      throw Error(unsupported)
    return { fields, pages: doc.getPageCount(), data }
  } catch {
    throw Error(unsupported)
  }
}
export type Template = Awaited<ReturnType<typeof inspect>>
// A local appearance for names that the built-in WinAnsi font cannot encode.
// The field value remains Unicode in editable forms.
async function localAppearance(doc: PDFDocument, field: PDFTextField, value: string) {
  const lines = value.split(/\r?\n/)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = '54px sans-serif'
  const w = Math.ceil(Math.max(...lines.map((v) => ctx.measureText(v).width))) + 18
  const h = lines.length * 76 + 12
  if (w > 8192 || h > 4096 || w * h > 4000000) throw Error('Shorten long fields to fit the page.')
  canvas.width = w
  canvas.height = h
  ctx.font = '54px sans-serif'
  lines.forEach((line, i) => ctx.fillText(line, 9, 61 + 76 * i))
  const png = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((v) => (v ? resolve(v) : reject(Error()))),
  )
  field.setImage(await doc.embedPng(await png.arrayBuffer()))
  canvas.width = 0
}
export async function filled(template: Template, row: string[], flat: boolean) {
  const doc = await open(template.data)
  const form = doc.getForm()
  const supported = new Set((await doc.embedFont(StandardFonts.Helvetica)).getCharacterSet())
  for (const [i, field] of form.getFields().entries()) {
    const v = row[i]
    if (field instanceof PDFTextField) {
      field.setText(v)
      if (Array.from(v).some((c) => !supported.has(c.codePointAt(0)!) && !/[\n\r]/.test(c)))
        await localAppearance(doc, field, v)
    } else if (field instanceof PDFCheckBox) v ? field.check() : field.uncheck()
    else if (
      field instanceof PDFRadioGroup ||
      field instanceof PDFDropdown ||
      field instanceof PDFOptionList
    ) {
      if (v) field.select(v)
      else field.clear()
    }
  }
  try {
    form.updateFieldAppearances()
    if (flat) {
      form.flatten({ updateFieldAppearances: false })
      // pdf-lib can leave dangling widget references for fields with separate Kids.
      for (const page of doc.getPages()) {
        const annotations = page.node.Annots()
        if (!annotations) continue
        for (let i = annotations.size() - 1; i >= 0; i--) {
          const entry = annotations.lookup(i)
          if (
            !entry ||
            (entry instanceof PDFDict && entry.get(PDFName.of('Subtype')) === PDFName.of('Widget'))
          )
            annotations.remove(i)
        }
      }
      doc.catalog.delete(PDFName.of('AcroForm'))
    }
    return new Uint8Array(await doc.save({ updateFieldAppearances: false }))
  } catch {
    throw Error('Check the form layout and use text supported by the PDF font.')
  }
}
export async function sampleForm() {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const page = doc.addPage([460, 480])
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  page.drawText('Membership record', {
    x: 40,
    y: 410,
    size: 24,
    font: bold,
    color: rgb(0.08, 0.32, 0.32),
  })
  const f = doc.getForm()
  for (const [i, name] of ['Name', 'Member ID', 'Plan', 'Confirmed'].entries()) {
    const y = 325 - i * 76
    page.drawText(name, { x: 40, y: y + 34, size: 11 })
    const rect = {
      x: 40,
      y,
      width: 375,
      height: 25,
      borderWidth: 1,
      borderColor: rgb(0.7, 0.76, 0.8),
    }
    if (i === 3) f.createCheckBox(name).addToPage(page, { ...rect, width: 25 })
    else if (i === 2) {
      const choice = f.createDropdown(name)
      choice.addOptions(['Standard', 'Pro'])
      choice.addToPage(page, rect)
    } else f.createTextField(name).addToPage(page, rect)
  }
  return new Uint8Array(await doc.save())
}

export async function billPdf(
  b: Bill,
  o: Settings,
  tr: (s: string) => string,
  measure: Awaited<ReturnType<typeof fontMeasure>>,
) {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const write = await writer(doc)
  const ink = rgb(0.1, 0.34, 0.34),
    pale = rgb(0.93, 0.96, 0.96)
  const width = 595,
    height = 842
  let page = doc.addPage([width, height])
  function wrap(s: string, len: number, size: number, strong = false) {
    const lines: string[] = []
    for (const part of s.split(/\r?\n/)) {
      let line = ''
      for (const word of part.split(/\s+/)) {
        const next = (line ? line + ' ' : '') + word
        if (measure(next, strong) * size <= len) {
          line = next
          continue
        }
        if (line) lines.push(line)
        line = ''
        for (const ch of word) {
          if (measure(line + ch, strong) * size > len) {
            lines.push(line)
            line = ''
          }
          line += ch
        }
      }
      if (line) lines.push(line)
    }
    return lines
  }
  async function text(
    s: string,
    x: number,
    y: number,
    w: number,
    size = 11,
    bold = false,
    right = false,
  ) {
    if (!s) return
    const unit = measure(s, bold)
    size = Math.min(size, w / unit)
    if (size < 7) throw Error('Shorten long fields to fit the page.')
    const width = unit * size
    await write(page, { text: s, width, size, bold }, right ? x - width : x, height - y)
  }
  const money = (s: string) => (o.comma ? s.replace('.', ',') : s)
  async function top() {
    page.drawRectangle({ x: 38, y: 801, width: 519, height: 4, color: ink })
    await text(tr(o.kind), 38, 85, 245, 26, true)
    await text('# ' + b.id, 557, 83, 245, 16, true, true)
    const left = wrap(o.seller, 236, 11),
      right = wrap([b.customer, b.address].filter(Boolean).join('\n'), 243, 11)
    const n = Math.max(left.length, right.length)
    if (n > 7) throw Error('Shorten long fields to fit the page.')
    await text(tr('From'), 38, 123, 235, 10, true)
    await text(tr('Bill to'), 305, 123, 236, 10, true)
    for (let j = 0; j < n; j++) {
      await text(left[j], 38, 142 + j * 15, 240)
      await text(right[j], 305, 142 + j * 15, 248)
    }
    const y = 163 + n * 15
    if (b.date) await text(tr('Date') + '   ' + b.date, 38, y, 233)
    if (b.due)
      await text(tr(o.kind === 'Invoice' ? 'Due date' : 'Valid until') + '   ' + b.due, 305, y, 250)
    page.drawRectangle({ x: 38, y: height - y - 52, width: 519, height: 29, color: pale })
    for (const [i, label] of ['Item', 'Quantity', 'Unit price', 'Tax', 'Amount'].entries())
      await text(
        tr(label),
        [46, 307, 402, 463, 550][i],
        y + 42,
        [191, 55, 85, 51, 80][i],
        10,
        true,
        i > 0,
      )
    return y + 75
  }
  const start = await top()
  let y = start
  async function fresh() {
    page = doc.addPage([width, height])
    y = await top()
  }
  const note = wrap(o.note, 510, 10)
  if (note.length > 7) throw Error('Shorten long fields to fit the page.')
  const summaryHeight = 108 + note.length * 14
  for (const [index, item] of b.items.entries()) {
    if (item.name.length > 600) throw Error('Shorten long fields to fit the page.')
    const lines = wrap(item.name, 195, 10)
    const h = lines.length * 14 + 14
    if (y + h + (index === b.items.length - 1 ? summaryHeight : 0) > 775 && y > start) await fresh()
    if (y + h > 775) throw Error('Shorten long fields to fit the page.')
    for (const [i, line] of lines.entries()) await text(line, 46, y + 14 * i, 197, 10)
    for (const [i, v] of [item.qty, item.price, item.rate, item.net].entries())
      await text(money(v), [307, 402, 463, 550][i], y, [55, 85, 51, 80][i], 10, false, true)
    y += h
    page.drawLine({
      start: { x: 38, y: height - y + 16 },
      end: { x: 557, y: height - y + 16 },
      thickness: 0.7,
      color: pale,
    })
  }
  if (y + summaryHeight > 775) await fresh()
  for (const [i, s] of ['Subtotal', 'Tax', 'Total'].entries()) {
    if (i === 2)
      page.drawRectangle({ x: 290, y: height - y - 9, width: 267, height: 30, color: pale })
    await text(tr(s), 305, y, 102, 11, i === 2)
    await text(
      (i === 2 ? o.currency + ' ' : '') + money([b.net, b.tax, b.total][i]),
      550,
      y,
      132,
      12,
      i === 2,
      true,
    )
    y += 26
  }
  for (const [i, line] of note.entries()) await text(line, 38, y + 16 + i * 14, 515, 10)
  for (const [i, p] of doc.getPages().entries()) {
    page = p
    await text(i + 1 + ' / ' + doc.getPageCount(), 557, 808, 90, 9, false, true)
  }
  return new Uint8Array(await doc.save())
}
export { fontMeasure }
