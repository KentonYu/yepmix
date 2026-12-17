import type { Batch } from './packing.ts'
import type { Measure } from './mailMerge.ts'
export const stocks = {
  A4: [(210 * 72) / 25.4, (297 * 72) / 25.4],
  Letter: [612, 792],
  '4 × 6 in': [288, 432],
}
export type Settings = {
  stock: keyof typeof stocks
  mode: 'Both documents' | 'Packing slips' | 'Pick list'
  store: string
  note: string
  address: boolean
}
type Line = { text: string; bold: boolean; size: number; width: number; x: number; y: number }
type Page = {
  w: number
  h: number
  lines: Line[]
  rules: number[]
  boxes: number[]
  order?: string
}
export function paginate(batch: Batch, opts: Settings, measure: Measure, t: (s: string) => string) {
  const [w, h] = stocks[opts.stock],
    small = w < 300,
    pad = small ? 15 : 35,
    area = w - pad * 2
  const size = small ? 9 : 11,
    gap = size * 1.36
  const pages: Page[] = []
  const fail = () => {
    throw Error('Text too long. Shorten the fields or choose a larger page.')
  }
  function wrap(s: string, max: number, pt: number, bold = false) {
    if (s.length > 500) fail()
    const lines: string[] = []
    let line = ''
    for (const part of s.trim().split(/\s+/)) {
      const next = line ? line + ' ' + part : part
      if (measure(next, bold) * pt <= max) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const ch of part) {
        if (measure(line + ch, bold) * pt > max) {
          lines.push(line)
          line = ''
        }
        line += ch
      }
    }
    if (line) lines.push(line)
    return lines
  }
  function document(items: Batch['list'], units: number, id?: string, address: string[] = []) {
    const start = pages.length
    let page: Page,
      y = 0
    function label(
      text: string,
      x: number,
      baseline: number,
      pt = size,
      bold = false,
      right = false,
    ) {
      if (!text) return
      const width = measure(text, bold) * pt
      if (width > area + 0.01) fail()
      page.lines.push({ text, bold, width, x: right ? x - width : x, y: baseline, size: pt })
    }
    const qtyWidth = small ? 52 : 85
    function begin() {
      if (pages.length >= 1200) throw Error('Use up to 1,200 pages per PDF.')
      page = { w, h, lines: [], rules: [], boxes: [], order: id }
      pages.push(page)
      y = pad
      function paragraph(s: string, pt: number, bold: boolean) {
        for (const l of wrap(s, area, pt, bold)) {
          label(l, pad, y + pt, pt, bold)
          y += pt * 1.32
        }
      }
      paragraph(opts.store, size, true)
      paragraph(t(id ? 'Packing slip' : 'Pick list'), small ? 16 : 23, true)
      if (id) paragraph(t('Order number') + '  ' + id, size + 1, true)
      y += 7
      if (id && opts.address && pages.length === start + 1 && address.length) {
        for (const l of address) paragraph(l, size, false)
        y += 7
      }
      page.rules.push(y)
      label(t('Item') + ' / SKU', pad, y + size + 4, size, true)
      const count = t('Quantity')
      const font = Math.min(size, (qtyWidth - 2) / measure(count, true))
      label(count, w - pad, y + size + 4, font, true, true)
      y += size + 10
      page.rules.push(y)
    }
    begin()
    const limit = h - pad - (small ? 24 : 30)
    const noteLines = id ? wrap(opts.note, area, size) : []
    for (const [index, p] of items.entries()) {
      const title = [p.item, p.variant].filter(Boolean).join(' · ')
      const lines = wrap(title || p.sku, area - qtyWidth - 19, size, true)
      const sku = title ? wrap(p.sku, area - qtyWidth - 19, size) : []
      const height = (lines.length + sku.length) * gap + 11
      const bottom =
        limit - (index === items.length - 1 && noteLines.length ? 12 + noteLines.length * gap : 0)
      if (y + height > bottom) {
        if (!page!.boxes.length) fail()
        begin()
        if (y + height > bottom) fail()
      }
      page!.boxes.push(y + 6)
      label(String(p.qty), w - pad, y + size + 5, size, true, true)
      let base = y + size + 5
      for (const s of lines) {
        label(s, pad + 17, base, size, true)
        base += gap
      }
      for (const s of sku) {
        label(s, pad + 17, base)
        base += gap
      }
      y += height
      page!.rules.push(y)
    }
    if (id && opts.note.trim()) {
      const lines = noteLines
      if (y + 12 + lines.length * gap > limit) fail()
      y += 10
      for (const l of lines) {
        label(l, pad, y + size)
        y += gap
      }
    }
    const total = pages.length - start
    for (let i = start; i < pages.length; i++) {
      page = pages[i]
      const footer = h - pad - 2
      page.rules.push(footer - size - 6)
      label(t('Units') + '  ' + units, pad, footer, size, true)
      label(i - start + 1 + ' / ' + total, w - pad, footer, size, false, true)
    }
  }
  if (opts.mode !== 'Packing slips') document(batch.list, batch.units)
  if (opts.mode !== 'Pick list')
    for (const order of batch.orders) document(order.items, order.units, order.id, order.address)
  return { pages, pad }
}
export type Plan = ReturnType<typeof paginate>
