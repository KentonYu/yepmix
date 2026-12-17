import { Decimal } from 'decimal.js'
import type { Sheet } from './mailMerge.ts'

export const billingSample: Sheet = {
  sheet: 'Items',
  head: [
    'Number',
    'Customer',
    'Address',
    'Date',
    'Due date',
    'Item',
    'Quantity',
    'Unit price',
    'Tax %',
  ],
  rows: [
    [
      '1042',
      'Northwind Studio',
      '11 Lake Street, Boston',
      '2026-06-01',
      '2026-06-30',
      'Design services',
      '4',
      '95.00',
      '5',
    ],
    ['1042', 'Northwind Studio', '', '', '', 'Print proofs', '2', '18.50', '5'],
    [
      '1043',
      'Maple Paper Co.',
      '28 Pine Road, Portland',
      '2026-06-02',
      '2026-07-01',
      'Art direction',
      '3',
      '110.00',
      '0',
    ],
  ],
}
export const formSample: Sheet = {
  sheet: 'People',
  head: ['Name', 'Member ID', 'Plan', 'Confirmed'],
  rows: [
    ['Casey Park', '00017', 'Standard', 'Yes'],
    ['Sam Rivera', '00018', 'Pro', 'No'],
  ],
}
export const columns = [
  'Document number',
  'Customer',
  'Address',
  'Date',
  'Due date',
  'Item',
  'Quantity',
  'Unit price',
  'Tax rate (%)',
]
const aliases = [
  'number|document number|invoice|invoice no|invoice number|invoice id|quote number|order|order number|order id|rechnungsnummer|facture|n° facture|factura|請求書番号|单号|单据编号|发票号|发票号码|订单号|报价单号',
  'customer|customer name|client|bill to|company|name|kunde|cliente|宛名|客户|客户名称',
  'address|billing address|customer address|adresse|dirección|住所|地址',
  'date|issued|invoice date|issue date|datum|fecha|日付|日期|开票日期',
  'due|due date|expires|valid until|fällig|échéance|vencimiento|期限|到期日',
  'item|product|description|service|item name|artikel|article|producto|品名|商品|商品名称|产品名称',
  'qty|quantity|hours|menge|quantité|cantidad|数量',
  'price|unit price|rate|unit cost|einzelpreis|prix unitaire|precio unitario|単価|单价',
  'tax|tax %|tax rate|vat|vat rate|mwst|tva|iva|税率',
]
export function normalize(s: string) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}
export function match(head: string[], choices: string[]) {
  const keys = head.map(normalize)
  return choices.map((c) => {
    for (const field of c.split('|')) {
      const i = keys.indexOf(normalize(field))
      if (i !== -1 && normalize(field) && keys.lastIndexOf(normalize(field)) === i) return i
    }
    return -1
  })
}
export const billingMap = (head: string[]) => match(head, aliases)
export const defaults = { kind: 'Invoice', seller: '', note: '', currency: 'USD', comma: false }
export type Settings = typeof defaults
export const currencies = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'JPY',
  'CNY',
  'INR',
  'CHF',
  'NZD',
  'SGD',
  'HKD',
  'MXN',
  'BRL',
  'KRW',
]
type Item = { name: string; qty: string; price: string; rate: string; net: string }
export type Bill = {
  id: string
  customer: string
  address: string
  date: string
  due: string
  items: Item[]
  net: string
  tax: string
  total: string
}
export function bills(sheet: Sheet, m: number[], o: Settings) {
  if (sheet.rows.length > 5000) throw Error('Use up to 5,000 rows and 500 orders.')
  if ([0, 1, 5, 6, 7].some((i) => m[i] < 0))
    throw Error('Map number, customer, item, quantity and unit price.')
  const used = m.filter((i) => i >= 0)
  if (new Set(used).size !== used.length) throw Error('Choose a different column for each field.')
  const places = ['JPY', 'KRW'].includes(o.currency) ? 0 : 2
  const groups = new Map<string, Bill>()
  for (const [i, row] of sheet.rows.entries()) {
    const fail = (message: string): never => {
      throw Error('Record ' + (i + 1) + '. ' + message)
    }
    const [id, customer, address, date, due, item, qty, price, rate] = m.map((j) =>
      (row[j] || '').trim(),
    )
    if (!id || !item) fail('Enter a document number and item.')
    const parse = (v: string) => {
      if (!(o.comma ? /^\d{1,10}(,\d{1,4})?$/ : /^\d{1,10}(\.\d{1,4})?$/).test(v))
        return fail(
          'Check the decimal separator. Use positive numbers without thousands separators.',
        )
      return new Decimal(v.replace(',', '.'))
    }
    if (rate === '%') fail('Quantity must be positive and tax must be between 0 and 100.')
    const q = parse(qty),
      p = parse(price),
      r = parse(rate.replace(/%$/, '').trim() || '0')
    if (q.isZero() || r.gt(100))
      fail('Quantity must be positive and tax must be between 0 and 100.')
    let g = groups.get(id)
    if (!g) {
      if (!customer) fail('Enter a customer on the first line of each document.')
      g = { id, customer, address, date, due, items: [], net: '0', tax: '0', total: '0' }
      groups.set(id, g)
      if (groups.size > 500) throw Error('Use up to 5,000 rows and 500 orders.')
    }
    for (const [key, s] of Object.entries({ customer, address, date, due }) as [
      keyof Pick<Bill, 'customer' | 'address' | 'date' | 'due'>,
      string,
    ][]) {
      if (s && g[key] && g[key] !== s)
        fail('Customer, address or dates differ for the same number.')
      if (s) g[key] = s
    }
    const net = q.mul(p).toDecimalPlaces(places, Decimal.ROUND_HALF_UP)
    const tax = net.mul(r).div(100).toDecimalPlaces(places, Decimal.ROUND_HALF_UP)
    const total = new Decimal(g.total).plus(net).plus(tax)
    if (total.gte('1e12')) fail('Amount too large.')
    g.items.push({
      name: item,
      qty: q.toFixed(),
      price: p.toFixed(Math.max(places, p.dp())),
      rate: r.toFixed() + '%',
      net: net.toFixed(places),
    })
    g.net = new Decimal(g.net).plus(net).toFixed(places)
    g.tax = new Decimal(g.tax).plus(tax).toFixed(places)
    g.total = total.toFixed(places)
  }
  return Array.from(groups.values())
}

export type FormField = {
  name: string
  type: 'text' | 'check' | 'choice'
  required: boolean
  options?: string[]
  max?: number
}
export function formRows(sheet: Sheet, fields: FormField[], map: number[]) {
  if (!map.some((i) => i >= 0)) throw Error('Map at least one field.')
  if (sheet.rows.length > 200) throw Error('Use up to 200 rows.')
  return sheet.rows.map((row, i) =>
    fields.map((field, j) => {
      const value = (row[map[j]] || '').trim()
      function fail() {
        throw Error('Record ' + (i + 1) + '. ' + field.name)
      }
      if ((!value && field.required) || value.length > 4096) fail()
      if (field.type === 'check') {
        if (/^(?:1|x|true|yes|ja|oui|sí|是|はい)$/i.test(value)) return 'yes'
        if (field.required || !/^(?:0|false|no|nein|non|否|いいえ)?$/i.test(value)) fail()
        return ''
      }
      if (field.type === 'choice' && value && !field.options!.includes(value)) fail()
      if (field.max && value.length > field.max) fail()
      return value
    }),
  )
}
export function outputName(prefix: string, index: number, label = '') {
  const cleaned = label.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 60)
  return prefix + '-' + String(index + 1).padStart(3, '0') + (cleaned ? '-' + cleaned : '') + '.pdf'
}
