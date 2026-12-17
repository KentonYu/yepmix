import { centsOf } from './reconcile.ts'
import type { Sheet } from './mailMerge'
import type { Report, Table } from './financeReports'

export type Mode = 'reorder' | 'abc'
export const labels = {
  sku: 'SKU',
  stock: 'On hand',
  sold: 'Units sold',
  incoming: 'Due within lead time',
  lead: 'Lead time (days)',
  pack: 'Case size',
  minimum: 'Minimum order',
  supplier: 'Supplier',
  cost: 'Unit cost',
  currency: 'Currency',
  revenue: 'Revenue',
}
type Field = keyof typeof labels
export const required: Record<Mode, Field[]> = {
  reorder: ['sku', 'stock', 'sold'],
  abc: ['sku', 'revenue'],
}
export const optional: Record<Mode, Field[]> = {
  reorder: ['incoming', 'lead', 'pack', 'minimum', 'supplier', 'cost', 'currency'],
  abc: ['currency'],
}
const aliases: Record<Field, string[]> = {
  sku: [
    'product code',
    'variant sku',
    'item code',
    '商品编码',
    '货号',
    '商品コード',
    'artikelnummer',
    'référence',
    'referencia',
  ],
  stock: [
    'available',
    'stock',
    'inventory',
    'current stock',
    'qty on hand',
    '现有库存',
    '库存',
    '可用库存',
    '在庫',
    'bestand',
  ],
  sold: [
    'quantity sold',
    'sales qty',
    '销量',
    '销售数量',
    '出库数量',
    '販売数',
    'vendidos',
    'verkaufte stück',
  ],
  incoming: ['confirmed incoming', '到货量', '交期内到货量'],
  lead: ['lead time', 'lead days', '交货期', '交期', '交期天数'],
  pack: ['pack size', 'case pack', '箱规', '装箱数', '每箱数量'],
  minimum: ['moq', 'min order qty', '起订量', '最小起订量'],
  supplier: ['vendor', '供应商', '仕入先', 'lieferant', 'proveedor', 'fournisseur'],
  cost: ['cost', 'purchase price', '成本价', '采购单价', '単価'],
  currency: ['currency code', '货币', '通貨'],
  revenue: [
    'sales',
    'net sales',
    'total sales',
    'gross sales',
    'sales amount',
    '销售额',
    '总销售额',
    '净销售额',
    '净收入',
    '総売上高',
    '純売上高',
    'bruttoumsatz',
    'nettoumsatz',
    'ventas netas',
    'ventas totales',
    'ventes nettes',
    'ventes brutes',
    '销售收入',
    '营业额',
    '売上高',
    'umsatz',
    'ventas',
    'chiffre d’affaires',
  ],
}
export type Options = {
  map: Partial<Record<Field, number>>
  comma: boolean
  period: number
  lead: number
  safety: number
  review: number
  a: number
  ab: number
}
type Translate = (key: string) => string
const identity: Translate = (x) => x
export function defaults(mode: Mode, head: string[], tr: Translate = identity): Options {
  const normalize = (v: string) =>
    v
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s_().-]/g, '')
  const map: Options['map'] = {}
  for (const key of [...required[mode], ...optional[mode]]) {
    const names = [labels[key], tr(labels[key]), ...aliases[key]].map(normalize)
    // Multiple matches (for example gross and net sales) require an explicit choice.
    const matches = head.flatMap((h, i) => (names.includes(normalize(h)) ? [i] : []))
    map[key] = matches.length === 1 ? matches[0] : -1
  }
  return { map, comma: false, period: 30, lead: 7, safety: 3, review: 14, a: 80, ab: 95 }
}
const moneyError = 'Check the amount and decimal separator.'
const qtyError = 'Check quantities, lead time and case size.'
function checkAmount(n: number) {
  if (!Number.isSafeInteger(n) || Math.abs(n) > 999999999999999) throw Error(moneyError)
  return n
}
const days = (v: number, min = 0) => Number.isInteger(v) && v >= min && v <= 3650
export function analyze(
  mode: Mode,
  { head, rows }: Pick<Sheet, 'head' | 'rows'>,
  o: Options,
): Report {
  if (!rows.length || rows.length > 10000) throw Error('Use 1 to 10,000 rows per sheet.')
  const col = (k: Field) => o.map[k] ?? -1
  const fields = [...required[mode], ...optional[mode].filter((k) => col(k) !== -1)]
  if (required[mode].some((k) => col(k) < 0))
    throw Error('Select a column for each required field.')
  const columns = fields.map(col)
  if (
    columns.some((i) => !Number.isInteger(i) || i < 0 || i >= head.length) ||
    new Set(columns).size !== columns.length
  )
    throw Error('Choose different columns for each field.')
  if (
    mode === 'abc' &&
    !(Number.isInteger(o.a) && Number.isInteger(o.ab) && o.a > 0 && o.a < o.ab && o.ab < 100)
  )
    throw Error('Use whole percentages with 0 < A < A+B < 100.')
  if (
    mode === 'reorder' &&
    !(days(o.period, 1) && days(o.lead) && days(o.review, 1) && days(o.safety))
  )
    throw Error('Use 1–3650 days. Lead time and safety days may be zero.')
  let currency = ''
  const totals = new Map<string, number>()
  const plans: Plan[] = []
  const unique = new Set<string>()
  rows.forEach((row, index) => {
    try {
      const cell = (k: Field) => (row[col(k)] ?? '').trim()
      const sku = cell('sku')
      if (!sku || sku.length > 128) throw Error('Check for missing or long values.')
      if (col('currency') >= 0) {
        const code = cell('currency').toUpperCase()
        if (!/^[A-Z]{3}$/.test(code)) throw Error('Use a three-letter currency code.')
        if (currency && currency !== code) throw Error('Use one currency per worksheet.')
        currency = code
      }
      if (mode === 'abc') {
        const amount = centsOf(cell('revenue'), o.comma)
        if (amount === null || amount < 0) throw Error(moneyError)
        totals.set(sku, checkAmount((totals.get(sku) ?? 0) + amount))
        return
      }
      if (unique.has(sku)) throw Error('Use one row per SKU.')
      unique.add(sku)
      const qty = (k: Field, fallback?: number) => {
        const value = cell(k)
        if (!value && fallback !== undefined) return fallback
        if (!(k === 'stock' ? /^-?\d{1,8}$/ : /^\d{1,8}$/).test(value)) throw Error(qtyError)
        return Number(value)
      }
      const stock = qty('stock'),
        sold = qty('sold'),
        incoming = qty('incoming', 0),
        lead = qty('lead', o.lead),
        pack = qty('pack', 1),
        minimum = qty('minimum', 0)
      if (pack < 1 || !days(lead)) throw Error(qtyError)
      const cost = col('cost') < 0 ? 0 : centsOf(cell('cost'), o.comma)
      if (cost === null || cost < 0) throw Error(moneyError)
      const position = stock + incoming
      const point = Math.ceil((sold * (lead + o.safety)) / o.period)
      const target = Math.ceil((sold * (lead + o.safety + o.review)) / o.period)
      const need = position <= point ? target - position : 0
      const order = need > 0 ? Math.ceil(Math.max(need, minimum) / pack) * pack : 0
      const cover = sold ? Math.floor((Math.max(0, stock) * o.period) / sold) : ''
      const supplier = cell('supplier')
      if (supplier.length > 128) throw Error('Check for missing or long values.')
      plans.push({
        sku,
        stock,
        sold,
        incoming,
        lead,
        pack,
        minimum,
        supplier,
        cost,
        order,
        point,
        target,
        cover,
        value: checkAmount(order * cost),
      })
    } catch (e) {
      throw Error('Record ' + (index + 1) + '. ' + (e as Error).message)
    }
  })
  const tables =
    mode === 'abc' ? rank(totals, currency, o) : purchase(plans, currency, col('cost') >= 0)
  return { tables, count: rows.length }
}

type Plan = {
  sku: string
  stock: number
  sold: number
  incoming: number
  lead: number
  pack: number
  minimum: number
  supplier: string
  cost: number
  order: number
  point: number
  target: number
  cover: number | ''
  value: number
}

function purchase(plans: Plan[], currency: string, priced: boolean): Table[] {
  const orders = plans
    .filter((p) => p.order > 0)
    .sort((a, b) => a.supplier.localeCompare(b.supplier) || a.sku.localeCompare(b.sku))
  const groups = new Map<string, { skus: number; qty: number; cost: number }>()
  for (const p of orders) {
    const g = groups.get(p.supplier) ?? { skus: 0, qty: 0, cost: 0 }
    g.skus++
    g.qty += p.order
    g.cost = checkAmount(g.cost + p.value)
    groups.set(p.supplier, g)
  }
  checkAmount([...groups.values()].reduce((sum, g) => sum + g.cost, 0))
  const amount = priced ? ['Order cost', 'Currency'] : []
  const all: Table = {
    name: 'All SKUs',
    head: [
      'SKU',
      'Order qty',
      'Days of cover',
      'Reorder point',
      'Target stock',
      labels.stock,
      labels.incoming,
      labels.sold,
      labels.lead,
      labels.pack,
      labels.minimum,
      labels.supplier,
      ...amount,
    ],
    money: priced ? [12] : [],
    rows: plans.map((p) => [
      p.sku,
      p.order,
      p.cover,
      p.point,
      p.target,
      p.stock,
      p.incoming,
      p.sold,
      p.lead,
      p.pack,
      p.minimum,
      p.supplier,
      ...(priced ? [p.value / 100, currency] : []),
    ]),
  }
  const buy: Table = {
    name: 'Purchase list',
    head: [
      'Supplier',
      'SKU',
      'Order qty',
      labels.pack,
      labels.minimum,
      ...(priced ? [labels.cost, ...amount] : []),
    ],
    money: priced ? [5, 6] : [],
    rows: orders.map((p) => [
      p.supplier,
      p.sku,
      p.order,
      p.pack,
      p.minimum,
      ...(priced ? [p.cost / 100, p.value / 100, currency] : []),
    ]),
  }
  const summary: Table = {
    name: 'By supplier',
    head: ['Supplier', 'SKUs', 'Order qty', ...amount],
    money: priced ? [3] : [],
    rows: Array.from(groups, ([supplier, g]) => [
      supplier,
      g.skus,
      g.qty,
      ...(priced ? [g.cost / 100, currency] : []),
    ]),
  }
  return orders.length ? [buy, summary, all] : [all, buy, summary]
}

function rank(totals: Map<string, number>, currency: string, o: Options): Table[] {
  const sorted = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const total = checkAmount(sorted.reduce((n, [, amount]) => n + amount, 0))
  if (!total) throw Error('Enter at least one positive sale.')
  const pct = (n: number) => Math.round((n * 10000) / total) / 100
  const summary: Table = {
    name: 'Summary',
    head: ['ABC', 'SKUs', 'Revenue', 'Currency', 'Share %'],
    rows: [],
    money: [2],
  }
  const detail: Table = {
    name: 'SKU ranking',
    head: ['SKU', 'ABC', 'Revenue', 'Currency', 'Share %', 'Cumulative %'],
    rows: [],
    money: [2],
  }
  const groups = { A: { sum: 0, n: 0 }, B: { sum: 0, n: 0 }, C: { sum: 0, n: 0 } }
  let running = 0,
    last = -1,
    grade: keyof typeof groups = 'A'
  // Classify the entire tie group by its starting share. Compare exact cents at the boundaries.
  const before = (pct: number) => BigInt(running) * 100n < BigInt(total) * BigInt(pct)
  for (const [sku, value] of sorted) {
    if (last !== value) grade = before(o.a) ? 'A' : before(o.ab) ? 'B' : 'C'
    running += value
    groups[grade].sum += value
    groups[grade].n++
    detail.rows.push([sku, grade, value / 100, currency, pct(value), pct(running)])
    last = value
  }
  summary.rows = Object.entries(groups).map(([key, g]) => [
    key,
    g.n,
    g.sum / 100,
    currency,
    pct(g.sum),
  ])
  return [detail, summary]
}
