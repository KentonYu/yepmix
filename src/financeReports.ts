import { centsOf } from './reconcile.ts'
import type { Sheet } from './mailMerge'

export type Mode = 'aging' | 'categories' | 'duplicates'
export const names = {
  party: 'Customer',
  vendor: 'Payee',
  ref: 'Invoice number',
  id: 'Payment ID',
  date: 'Date',
  due: 'Due date',
  balance: 'Balance due',
  amount: 'Amount',
  currency: 'Currency',
  memo: 'Description',
  debit: 'Debit',
  credit: 'Credit',
}
export type Field = keyof typeof names
export type Options = {
  map: Partial<Record<Field, number>>
  comma: boolean
  split: boolean
  dayFirst: boolean
  asOf: string
  window: number
  rules: string
}
export type Table = { name: string; head: string[]; rows: (number | string)[][]; money: number[]; rawColumns?: number[] }
export type Report = { tables: Table[]; count: number }
const periods = ['Current', '1–30', '31–60', '61–90', '91+', 'Credits']
const aliases: Record<Field, string[]> = {
  party: [
    'customer',
    'client',
    'company',
    'kunde',
    'cliente',
    '顧客',
    '取引先',
    '客户',
    '客户名称',
    '客户名',
  ],
  vendor: [
    'payee',
    'vendor',
    'supplier',
    'recipient',
    'empfänger',
    'fournisseur',
    'proveedor',
    '支払先',
    '收款方',
    '收款人',
    '供应商',
    '对方户名',
  ],
  ref: [
    'invoice',
    'invoicenumber',
    'invoiceid',
    'invoice#',
    'reference',
    'rechnungsnummer',
    'numérodefacture',
    'númerodefactura',
    '請求書番号',
    '发票号',
    '发票号码',
    '发票编号',
  ],
  id: [
    'paymentid',
    'transactionid',
    '取引id',
    '交易编号',
    '交易流水号',
    '流水号',
    '付款编号',
    '交易id',
  ],
  date: [
    'date',
    'paymentdate',
    'transactiondate',
    'datum',
    'fecha',
    '日付',
    '日期',
    '付款日期',
    '交易日期',
  ],
  due: [
    'duedate',
    'due',
    'fälligkeitsdatum',
    'échéance',
    'vencimiento',
    '支払期限',
    '到期日',
    '到期日期',
    '应收日期',
  ],
  balance: [
    'balancedue',
    'balance',
    'outstanding',
    'openamount',
    'restbetrag',
    'soldedû',
    'saldopendiente',
    '未収残高',
    '未收余额',
    '未收金额',
    '未结余额',
    '余额',
    '应收余额',
  ],
  memo: [
    'description',
    'memo',
    'details',
    'merchant',
    'payee',
    'beschreibung',
    'descripción',
    '摘要',
    '描述',
    '交易摘要',
    '交易说明',
    '商户名称',
    '备注',
  ],
  amount: [
    'amount',
    'paymentamount',
    'amountpaid',
    'betrag',
    'montant',
    'importe',
    '金額',
    '金额',
    '交易金额',
    '付款金额',
    '收付款金额',
  ],
  debit: ['debit', 'withdrawal', 'soll', 'débit', 'débito', '出金', '支出', '借方', '借方金额'],
  credit: ['credit', 'deposit', 'haben', 'crédit', 'crédito', '入金', '收入', '贷方', '贷方金额'],
  currency: [
    'currency',
    'currencycode',
    'währung',
    'devise',
    'moneda',
    '通貨',
    '币种',
    '货币',
    '货币代码',
  ],
}
export function fields(mode: Mode, split: boolean): Field[] {
  if (mode === 'aging') return ['party', 'ref', 'due', 'balance', 'currency']
  if (mode === 'duplicates') return ['vendor', 'date', 'amount', 'ref', 'id', 'currency']
  return [
    'memo',
    ...(split ? (['debit', 'credit'] as const) : (['amount'] as const)),
    'date',
    'currency',
  ]
}
export function optional(mode: Mode, f: Field) {
  return (
    f === 'currency' ||
    f === 'id' ||
    (mode === 'duplicates' && f === 'ref') ||
    (mode === 'categories' && f === 'date')
  )
}
export function initial(head: string[], asOf: string, rules: string): Options {
  const keys = head.map((k) => k.toLowerCase().replace(/[\s_.-]/g, ''))
  const map: Options['map'] = {}
  for (const f of Object.keys(names) as Field[])
    map[f] = aliases[f].map((n) => keys.indexOf(n)).find((n) => n >= 0) ?? -1
  return {
    map,
    asOf,
    rules,
    window: 3,
    split: map.amount === -1 && map.debit !== -1 && map.credit !== -1,
    comma: false,
    dayFirst: false,
  }
}
export function day(text: string, dayFirst: boolean) {
  const match = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/.exec(text.trim())
  if (!match) return null
  const [, a, b, c] = match
  const iso = a.length === 4
  if (!iso && c.length !== 4 && c.length !== 2) return null
  if ((iso && c.length > 2) || (!iso && a.length > 2)) return null
  const year = iso ? +a : c.length === 2 ? 2000 + Number(c) : +c
  const month = iso || dayFirst ? +b : +a
  const date = iso ? +c : dayFirst ? +a : +b
  const time = Date.UTC(year, month - 1, date)
  const parsed = new Date(time)
  if (
    year < 1900 ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== date ||
    parsed.getUTCFullYear() !== year
  )
    return null
  return time / 86400000
}
const isoDate = (d: number) => new Date(d * 86400000).toISOString().slice(0, 10)
const normalized = (s: string) => s.toLowerCase().replace(/\s+/g, ' ')
export function analyze(
  mode: Mode,
  sheet: Sheet,
  o: Options,
  translate: (k: string) => string = (k) => k,
): Report {
  const { map } = o
  const required = fields(mode, o.split)
  const assigned = new Set<number>()
  for (const field of required) {
    const n = map[field] ?? -1
    if (n === -1 && optional(mode, field)) continue
    if (!Number.isInteger(n) || n < 0 || n >= sheet.head.length || assigned.has(n))
      throw Error('Choose different columns for each field.')
    assigned.add(n)
  }
  if (!sheet.rows.length || sheet.rows.length > 10000)
    throw Error('Use 1 to 10,000 rows per sheet.')
  const rules =
    mode === 'categories'
      ? o.rules
          .split(/\r?\n/)
          .filter((s) => s.trim())
          .map((line) => {
            const [label, ...words] = line.split(/[=＝]/).map((s) => s.trim())
            const phrases = words[0]?.split(/[,，]/).map((s) => normalized(s.trim()))
            if (
              !label ||
              label.length > 60 ||
              words.length !== 1 ||
              !phrases?.length ||
              phrases.some((s) => !s || s.length > 60)
            )
              throw Error('Check the category rules.')
            return { label, phrases }
          })
      : []
  if (rules.reduce((n, r) => n + r.phrases.length, 0) > 100)
    throw Error('Check the category rules.')
  const cut = day(o.asOf, false)
  if (mode === 'aging' && cut === null) throw Error('Check the date format.')
  if (mode === 'duplicates' && (!Number.isInteger(o.window) || o.window < 0 || o.window > 90))
    throw Error('Use 0 to 90 days.')
  const lines = sheet.rows.map((row, i) => {
    const fail = (msg: string): never => {
      throw Error('Record ' + (i + 1) + '. ' + msg)
    }
    const get = (key: Field, allow = false) => {
      if ((map[key] ?? -1) < 0) return ''
      const s = row[map[key]!].trim()
      if ((!s && !allow) || s.length > 500 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))
        fail('Check for missing or long values.')
      return s
    }
    const cash = (key: Field, blank = false) => {
      const s = get(key, blank)
      if (blank && !s) return 0
      const value = centsOf(s, o.comma)
      return value ?? fail('Check the amount and decimal separator.')
    }
    const currency = get('currency').toUpperCase()
    if (currency && !/^[A-Z]{3}$/.test(currency)) fail('Use a three-letter currency code.')
    const label = get(mode === 'aging' ? 'party' : mode === 'categories' ? 'memo' : 'vendor')
    let amount = 0
    if (mode === 'categories' && o.split) {
      const debit = cash('debit', true),
        credit = cash('credit', true)
      if (debit < 0 || credit < 0 || !!debit === !!credit) fail('Enter either a debit or a credit.')
      amount = credit - debit
    } else amount = cash(mode === 'aging' ? 'balance' : 'amount')
    if (mode === 'duplicates' && amount === 0) fail('Check the amount and decimal separator.')
    const raw = mode === 'categories' ? '' : get(mode === 'aging' ? 'due' : 'date')
    const date = raw ? (day(raw, o.dayFirst) ?? fail('Check the date format.')) : 0
    return {
      record: i + 1,
      label,
      currency,
      amount,
      date,
      ref: mode === 'categories' ? '' : get('ref', mode === 'duplicates'),
      id: mode === 'duplicates' ? get('id', true) : '',
      original: mode === 'categories' ? get('date', true) : '',
    }
  })
  const detail: Table = { name: 'Details', head: [], money: [], rows: [] }
  const summary: Table = { name: 'Summary', head: [], money: [], rows: [] }
  if (mode === 'aging') {
    const seen = new Set<string>()
    const groups = new Map<string, { customer: string; currency: string; totals: number[] }>()
    detail.head = [
      'Record',
      'Customer',
      'Invoice number',
      'Currency',
      'Due date',
      'As of',
      'Days overdue',
      'Aging bucket',
      'Balance due',
    ]
    detail.money = [8]
    for (const r of lines) {
      const id = JSON.stringify([r.label, r.currency, r.ref])
      if (seen.has(id)) throw Error('Record ' + r.record + '. Duplicate invoice number.')
      seen.add(id)
      const days = Math.max(0, cut! - r.date)
      const bucket =
        r.amount < 0 ? 5 : days === 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4
      const key = JSON.stringify([r.label, r.currency])
      const group = groups.get(key) ?? {
        customer: r.label,
        currency: r.currency,
        totals: Array<number>(6).fill(0),
      }
      group.totals[bucket] += r.amount
      groups.set(key, group)
      detail.rows.push([
        r.record,
        r.label,
        r.ref,
        r.currency,
        isoDate(r.date),
        isoDate(cut!),
        days,
        translate(periods[bucket]),
        r.amount / 100,
      ])
    }
    summary.head = ['Customer', 'Currency', ...periods, 'Net balance']
    summary.money = [2, 3, 4, 5, 6, 7, 8]
    for (const g of groups.values())
      summary.rows.push([
        g.customer,
        g.currency,
        ...g.totals.map((n) => n / 100),
        g.totals.reduce((a, b) => a + b, 0) / 100,
      ])
  } else if (mode === 'categories') {
    detail.head = [
      'Record',
      'Date',
      'Description',
      'Category',
      'Currency',
      'Amount',
      'Matched keyword',
    ]
    detail.money = [5]
    const groups = new Map<
      string,
      { category: string; currency: string; debit: number; credit: number; count: number }
    >()
    for (const r of lines) {
      const memo = normalized(r.label)
      let category = translate('Uncategorized'),
        word = ''
      for (const rule of rules) {
        const match = rule.phrases.find((w) => memo.includes(w))
        if (match) {
          category = rule.label
          word = match
          break
        }
      }
      const key = JSON.stringify([category, r.currency])
      const g = groups.get(key) ?? { category, currency: r.currency, debit: 0, credit: 0, count: 0 }
      g.count++
      if (r.amount < 0) g.debit -= r.amount
      else g.credit += r.amount
      groups.set(key, g)
      detail.rows.push([r.record, r.original, r.label, category, r.currency, r.amount / 100, word])
    }
    summary.head = ['Category', 'Currency', 'Rows', 'Money in', 'Money out', 'Net balance']
    summary.money = [3, 4, 5]
    for (const g of groups.values())
      summary.rows.push([
        g.category,
        g.currency,
        g.count,
        g.credit / 100,
        g.debit / 100,
        (g.credit - g.debit) / 100,
      ])
  } else {
    detail.head = [
      'Record',
      'Payee',
      'Invoice number',
      'Payment ID',
      'Date',
      'Currency',
      'Amount',
      'Review reason',
      'Related records',
    ]
    detail.money = [6]
    // Keep one prior record per rule. Never expand a large group into all pairs.
    const links = lines.map(() => new Map<string, number>())
    const last = new Map<string, (typeof lines)[number]>()
    for (const r of [...lines].sort((a, b) => a.date - b.date)) {
      const vendor = normalized(r.label)
      function link(reason: string, keys: (number | string)[], near = false) {
        const key = JSON.stringify([reason, r.currency, ...keys])
        const prev = last.get(key)
        if (prev && (!near || r.date - prev.date <= o.window)) {
          links[prev.record - 1].set(reason, r.record)
          links[r.record - 1].set(reason, prev.record)
        }
        last.set(key, r)
      }
      if (r.id) link('Repeated ID', [r.id])
      if (r.ref) link('Repeated invoice', [vendor, r.ref, r.amount])
      link('Similar payment', [vendor, r.amount], true)
    }
    for (const r of lines) {
      const hits = links[r.record - 1]
      detail.rows.push([
        r.record,
        r.label,
        r.ref,
        r.id,
        isoDate(r.date),
        r.currency,
        r.amount / 100,
        Array.from(hits.keys(), translate).join(' · '),
        [...new Set(hits.values())].join(', '),
      ])
    }
    summary.name = 'Review'
    summary.head = detail.head
    summary.money = detail.money
    summary.rows = detail.rows.filter((row) => row[7])
  }
  return { tables: [summary, detail], count: lines.length }
}
