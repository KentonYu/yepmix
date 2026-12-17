import { linesOf, detect, value, type Fragment, type Options, type Grid } from './pdfTables.ts'

export type Mode = 'tables' | 'invoice' | 'bank'
export type Box = { x: number; y: number; w: number; h: number }
export type Areas = Record<string, Box>
export type Point = { x: number; y: number }
export const invoiceFields = [
  'Supplier',
  'Invoice number',
  'Invoice date',
  'Currency',
  'Subtotal',
  'Tax',
  'Total',
]
export const bankFields = ['Date', 'Description', 'Debit', 'Credit', 'Balance']
export const signedFields = ['Date', 'Description', 'Amount', 'Balance']

export function inside(p: Point, b: Box) {
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h
}

const labels = [
  /^(?:supplier|vendor|seller|from|issued by|lieferant|verkäufer|fournisseur|vendeur|proveedor|emisor|発行者|供应商|销售方)(?=[\s:：])/i,
  /^(?:(?:invoice|inv\.?|rechnungs?|facture|factura)[\s-]*(?:number|no\.?|nummer|num|id|nr\.?|n[°ºo]\.?|#)|(?:n[°ºo]\.?|numéro|número)\s*(?:de\s*)?(?:facture|factura)|請求書番号|发票号码|发票号|invoice(?=\s+[a-z]*[-/]?\d))/i,
  /^(?:invoice date|issue date|date issued|rechnungsdatum|date de facture|date d['’]émission|fecha de factura|fecha de emisión|date|datum|fecha|請求日|発行日|开票日期)/i,
  /^(?:currency|währung|devise|moneda|通貨|币种)/i,
  /^(?:sub[\s-]?total|net amount|total ht|sous-total|base imponible|zwischensumme|netto(?:betrag)?|小計|不含税金额)/i,
  /^(?:sales tax|tax(?: amount)?|vat|gst|tva|iva|mwst\.?|umsatzsteuer|消費税|税额)(?:\s*\(?[\d.,]+\s*%\)?)?/i,
  /^(?:grand total|invoice total|total due|total amount|total ttc|total factura|gesamtbetrag|rechnungsbetrag|gesamtsumme|gesamt|brutto|total|合計金額|合計|价税合计|总计)/i,
]
const amountToken = /^(?:[-+−]?\d[\d,.]*|\(\d[\d,.]*\)|\d[\d,.]*-)$/
function amount(s: string) {
  // Strip only explicit currency markers and groups of three. Do not
  // silently concatenate two different figures in a single PDF text run.
  let cleaned = s
    .replace(/(?:USD|EUR|GBP|CAD|AUD|CHF|JPY|CNY|INR|NZD|HKD|SGD|MXN|BRL|[$€£¥₹])/gi, '')
    .trim()
    .replace(/^([-+−])\s+/, '$1')
  if (/^[-+−(]?\d{1,3}(?:[\s’']\d{3})+(?:[.,]\d+)?[)-]?$/.test(cleaned))
    cleaned = cleaned.replace(/[\s’']/g, '')
  if (!amountToken.test(cleaned)) return ''
  return cleaned
    .replace(/^\+/, '')
    .replace(/−/g, '-')
    .replace(/^\((.+)\)$|^(.+)-$/, '-$1$2')
}
const currency = /\b(?:USD|EUR|GBP|CAD|AUD|CHF|JPY|CNY|INR|NZD|HKD|SGD|MXN|BRL)\b|[€£₹$¥]/i
function currencyCode(text: string) {
  const c = text.match(currency)?.[0].toUpperCase() || ''
  return c === '€' ? 'EUR' : c === '£' ? 'GBP' : c === '₹' ? 'INR' : c
}

export function invoice(words: Fragment[], zones: Record<string, Fragment[]>) {
  const rows = linesOf(words, 0.85).map((l) => l.cells.map((c) => c.text))
  const out = invoiceFields.map(() => '')
  const lines: string[] = []
  for (const row of rows) {
    let current = ''
    for (const cell of row) {
      if (current && labels.some((r) => r.test(cell))) {
        lines.push(current)
        current = ''
      }
      current = (current + ' ' + cell).trim()
    }
    lines.push(current)
  }
  for (const line of lines) {
    const i = labels.findIndex((r) => r.test(line))
    if (i < 0 || out[i]) continue
    const raw = line
      .replace(labels[i], '')
      .replace(/^[\s:：#]+/, '')
      .trim()
    if (!raw) continue
    if (i >= 4) out[i] = amount(raw)
    else if (i === 3) out[i] = currencyCode(raw) || raw
    else out[i] = raw
  }
  const due = lines.find((s) => /^(amount due|balance due|montant dû|importe a pagar)\b/i.test(s))
  if (!out[6] && due) out[6] = amount(due.replace(/^[^0-9(−-]+/, ''))
  if (!out[3])
    out[3] = currencyCode(
      lines
        .filter((l) => labels.slice(4).some((r) => r.test(l)) || l === due)
        .reverse()
        .join(' '),
    )
  for (const [i, field] of invoiceFields.entries()) {
    if (!zones[field]) continue
    const raw = linesOf(zones[field], 0.85)
      .map((l) => l.cells.map((c) => c.text).join(' '))
      .join(' ')
      .replace(labels[i], '')
      .replace(/^[\s:：#]+/, '')
      .trim()
    out[i] = i >= 4 ? amount(raw) : raw
  }
  return out[1] || out[6] || (Object.keys(zones).length && out.some(Boolean))
    ? [[invoiceFields, out]]
    : []
}

const headers = [
  /^(?:transaction date|posting date|posted|booking date|date(?: of transaction)?|datum|buchungstag|buchungsdatum|fecha(?: operación)?|date opération|日付|取引日|日期|交易日期)$/i,
  /^(?:description|details|transaction(?: details| description)?|narrative|memo|payee|particulars|buchungstext|verwendungszweck|libellé|détail|concepto|descripción|摘要|内容|交易说明)$/i,
  /^(?:debits?|withdrawals?|payments?|money out|paid out|soll|belastung|débit|cargo|debe|出金(?:額)?|支出|借方)$/i,
  /^(?:credits?|deposits?|money in|paid in|haben|gutschrift|crédit|abono|haber|入金(?:額)?|收入|贷方)$/i,
  /^(?:(?:running |closing |available )?balance|saldo|kontostand|solde|残高|余额)$/i,
  /^(?:amount|transaction amount|betrag|montant|importe|金額|金额)$/i,
]
type Column = { x: number; right: number; field: number }
export type BankLayout = { columns: Column[]; signed: boolean }
const monthNames =
  /^(?:jan(?:uary|vier|uar|v)?|feb(?:ruary|ruar|rero)?|févr?(?:ier)?|mar(?:ch|s|zo)?|märz|mär|mrz|apr(?:il)?|avr(?:il)?|abr(?:il)?|may[o]?|mai|jun(?:e|i|io)?|juin|jul(?:y|i|io)?|juil(?:let)?|aug(?:ust)?|août|ago(?:sto)?|sep(?:t(?:ember|embre|iembre)?)?|oct(?:ober|obre|ubre)?|okt(?:ober)?|nov(?:ember|embre|iembre)?|dec(?:ember)?|dez(?:ember)?|déc(?:embre)?|dic(?:iembre)?|ene(?:ro)?)\.?$/iu
function isDate(text: string) {
  if (/^(?:\d{1,4}[-./]\d{1,2}(?:[-./]\d{1,4})?\.?|(?:\d{4}年)?\d{1,2}月\d{1,2}日)$/.test(text))
    return true
  const match = /^(?:(\d{1,2})\s+([\p{L}.]+)|([\p{L}.]+)\s+(\d{1,2}))(?:,?\s+\d{2,4})?$/u.exec(text)
  return (
    !!match &&
    monthNames.test(match[2] || match[3]) &&
    +(match[1] || match[4]) >= 1 &&
    +(match[1] || match[4]) <= 31
  )
}

// Keep the bank's sign convention. Never infer a debit from a change in balance.
export function transactions(words: Fragment[], spacing: number, previous?: BankLayout) {
  let layout = previous,
    uncertain = 0
  const tables: string[][][] = []
  let current: string[][] | undefined
  for (const line of linesOf(words, spacing)) {
    const cols = line.cells.map((c) => ({
      x: c.x,
      right: c.x + c.width,
      field: headers.findIndex((h) => h.test(c.text.replace(/\s*\([A-Z$€£¥]{1,3}\)$/i, '').trim())),
    }))
    const has = (field: number) => cols.some((c) => c.field === field)
    if (has(0) && (has(5) || has(2) || has(3))) {
      layout = { columns: cols, signed: has(5) && !has(2) && !has(3) }
      current = undefined
      continue
    }
    if (!layout) continue
    const { columns, signed } = layout
    const cells = Array<string>(6).fill('')
    for (const c of line.cells) {
      const center = c.x + c.width / 2
      const index = columns.findIndex(
        (col, i) => i === columns.length - 1 || center < (col.right + columns[i + 1].x) / 2,
      )
      const field = columns[index].field
      if (field >= 0) cells[field] = (cells[field] + ' ' + c.text).trim()
    }
    if (!isDate(cells[0]) || line.cells.length < 2) {
      if (line.cells.length > 1 && (cells[2] || cells[3] || cells[5])) uncertain++
      continue
    }
    const row = signed ? [cells[0], cells[1], cells[5], cells[4]] : cells.slice(0, 5)
    for (let i = 2; i < row.length; i++) if (row[i]) row[i] = amount(row[i]) || row[i]
    if (!current) {
      current = [signed ? signedFields : bankFields]
      tables.push(current)
    }
    current.push(row)
  }
  return { tables, layout, uncertain }
}

export function extract(
  mode: Mode,
  words: Fragment[],
  spacing: number,
  areas: Areas,
  position: (w: Fragment) => Point,
  previous?: BankLayout,
): { tables: string[][][]; layout?: BankLayout; uncertain?: number } {
  const zone = (b: Box) => words.filter((w) => inside(position(w), b))
  const selected = areas.page ? zone(areas.page) : words
  if (mode === 'bank') return transactions(selected, spacing, previous)
  if (mode === 'invoice')
    return {
      tables: invoice(
        selected,
        Object.fromEntries(invoiceFields.filter((k) => areas[k]).map((k) => [k, zone(areas[k])])),
      ),
    }
  return { tables: detect(selected, spacing) }
}

export function warnings(g: Grid, mode: Mode, format: Options['numbers']) {
  if (mode === 'tables') return 0
  const num = (v: string) => value(v, format === 'Text' ? '1,234.56' : format)
  let count = 0
  const skip = new Set(g.skip)
  for (let i = 1; i < g.rows.length; i++) {
    if (skip.has(i)) continue
    const r = g.rows[i]
    if (mode === 'invoice') {
      const [net, tax, total] = r.slice(4).map(num)
      if (
        !r[0] ||
        !r[1] ||
        !r[2] ||
        !r[3] ||
        !r[6] ||
        typeof total !== 'number' ||
        (r[4] && typeof net !== 'number') ||
        (r[5] && typeof tax !== 'number') ||
        (typeof net === 'number' && typeof tax === 'number' && Math.abs(net + tax - total) > 0.005)
      )
        count++
    } else {
      const amounts = r.slice(2, -1).filter(Boolean)
      if (
        !isDate(r[0]) ||
        !r[1] ||
        amounts.length !== 1 ||
        r.slice(2).some((v) => v && typeof num(v) !== 'number')
      )
        count++
    }
  }
  return count
}
