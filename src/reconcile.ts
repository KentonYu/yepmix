import type { Sheet } from './mailMerge'

export type Mapping = {
  ref: number
  amount: number
  currency: number
  transaction: number
  comma: boolean
}
export type Ledger = { sheet: Sheet; columns: Mapping }
export const statuses = [
  'Paid in full',
  'Partially paid',
  'Unpaid',
  'Overpaid',
  'Unmatched payment',
] as const
export type Status = (typeof statuses)[number]
export type Entry = {
  ref: string
  currency: string
  billed: number | null
  received: number
  balance: number | null
  count: number
  status: Status
}
export type Payment = {
  ref: string
  currency: string
  amount: number
  transaction: string
  record: number
  status: Status
}
export type Report = { entries: Entry[]; payments: Payment[] }

export function suggest(head: string[], payments: boolean): Mapping {
  const keys = head.map((k) => k.toLowerCase().replace(/[\s_.-]/g, ''))
  function find(names: string[]) {
    for (const name of names) {
      const i = keys.indexOf(name)
      if (i !== -1) return i
    }
    return -1
  }
  return {
    ref: find([
      'invoicenumber',
      'invoiceid',
      'invoiceno',
      'invoice#',
      'invoice',
      'rechnungsnummer',
      'numérodefacture',
      'númerodefactura',
      '請求書番号',
      '发票号',
      '发票号码',
      '发票编号',
      'reference',
      'ref',
    ]),
    amount: find([
      ...(payments
        ? [
            'paymentamount',
            'amountpaid',
            'paid',
            'credit',
            'zahlung',
            'importeabonado',
            'montantpayé',
            '入金額',
            '收款金额',
            '实收金额',
          ]
        : [
            'invoicetotal',
            'invoiceamount',
            'total',
            'gesamt',
            'montanttotal',
            '合計',
            '請求額',
            '发票金额',
            '含税金额',
            '价税合计',
          ]),
      'amount',
      'betrag',
      'montant',
      'importe',
      '金額',
      '金额',
      '交易金额',
      '付款金额',
      '收付款金额',
    ]),
    currency: find([
      'currency',
      'currencycode',
      'währung',
      'devise',
      'moneda',
      '通貨',
      '币种',
      '货币',
      '货币代码',
    ]),
    transaction: payments
      ? find([
          'transactionid',
          'paymentid',
          'transaktionsid',
          'idtransaction',
          'iddepago',
          '取引id',
          '交易编号',
          '交易流水号',
          '流水号',
          '付款编号',
          '交易id',
        ])
      : -1,
    comma: false,
  }
}

// Integer cents remain safe even if 10,000 payments share one reference.
// Reject grouping separators instead of guessing the meaning of 1,234.
export function centsOf(raw: string, comma: boolean) {
  const value = raw.trim()
  if (!(comma ? /^[+-]?\d{1,8}(?:,\d{1,2})?$/ : /^[+-]?\d{1,8}(?:\.\d{1,2})?$/).test(value))
    return null
  const [integer, fraction = ''] = value.replace(/^[+-]/, '').split(/[.,]/)
  return (
    (Number(integer) * 100 + Number(fraction.padEnd(2, '0'))) * (value.startsWith('-') ? -1 : 1)
  )
}
export function reconcile(invoices: Ledger, receipts: Ledger): Report {
  const groups = new Map<string, Entry>()
  const payments: Payment[] = []
  const ids = new Set<string>()
  const key = (ref: string, currency: string) => currency + '|' + ref
  const multiCurrency = invoices.columns.currency >= 0
  if (multiCurrency !== receipts.columns.currency >= 0)
    throw Error('Map currency on both sides or use a single currency.')
  function read({ sheet, columns: c }: Ledger, incoming: boolean) {
    const selected = [c.ref, c.amount, ...[c.currency, c.transaction].filter((n) => n !== -1)]
    if (
      selected.some((n) => !Number.isInteger(n) || n < 0 || n >= sheet.head.length) ||
      new Set(selected).size !== selected.length
    )
      throw Error('Choose different columns for each field.')
    if (!sheet.rows.length || sheet.rows.length > 10000)
      throw Error('Use 1 to 10,000 rows per sheet.')
    sheet.rows.forEach((row, i) => {
      function invalid(reason: string): never {
        throw Error((incoming ? 'Payments' : 'Invoices') + '|' + (i + 1) + '|' + reason)
      }
      const ref = row[c.ref].trim()
      if (!ref || ref.length > 128 || /[\u0000-\u001f]/.test(ref))
        invalid('Use an invoice number of 1–128 characters.')
      const currency = c.currency < 0 ? '' : row[c.currency].trim().toUpperCase()
      if (c.currency >= 0 && !/^[A-Z]{3}$/.test(currency))
        invalid('Use a three-letter currency code.')
      const value = centsOf(row[c.amount], c.comma)
      if (value === null || value === 0 || (!incoming && value < 0))
        invalid('Check the amount and decimal separator.')
      const id = key(ref, currency)
      let entry = groups.get(id)
      if (!incoming && entry) invalid('Duplicate invoice number.')
      if (!entry) {
        entry = {
          ref,
          currency,
          billed: incoming ? null : value,
          received: 0,
          balance: null,
          count: 0,
          status: 'Unpaid',
        }
        groups.set(id, entry)
      }
      if (incoming) {
        const transaction = c.transaction < 0 ? '' : row[c.transaction].trim()
        if (c.transaction >= 0) {
          if (
            !transaction ||
            transaction.length > 128 ||
            /[\u0000-\u001f]/.test(transaction) ||
            ids.has(transaction)
          )
            invalid('Use unique payment IDs of 1–128 characters.')
          ids.add(transaction)
        }
        entry.received += value
        entry.count++
        payments.push({
          ref,
          currency,
          amount: value,
          transaction,
          record: i + 1,
          status: entry.status,
        })
      }
    })
  }
  read(invoices, false)
  read(receipts, true)
  const entries = Array.from(groups.values())
  for (const entry of entries) {
    if (entry.billed === null) {
      entry.status = 'Unmatched payment'
      continue
    }
    entry.balance = entry.billed - entry.received
    entry.status =
      entry.balance === 0
        ? 'Paid in full'
        : entry.balance < 0
          ? 'Overpaid'
          : entry.received <= 0
            ? 'Unpaid'
            : 'Partially paid'
  }
  for (const p of payments) p.status = groups.get(key(p.ref, p.currency))!.status
  return { entries, payments }
}

export const exampleInvoices: Sheet = {
  sheet: 'CSV',
  head: ['Invoice', 'Total', 'Currency'],
  rows: [
    ['INV-101', '120.00', 'USD'],
    ['INV-102', '300.00', 'USD'],
    ['INV-103', '90.00', 'USD'],
    ['INV-104', '45.00', 'USD'],
  ],
}
export const examplePayments: Sheet = {
  sheet: 'CSV',
  head: ['Reference', 'Amount', 'Currency', 'Payment ID'],
  rows: [
    ['INV-101', '80.00', 'USD', 'P01'],
    ['INV-101', '40.00', 'USD', 'P02'],
    ['INV-102', '250.00', 'USD', 'P03'],
    ['INV-102', '-10.00', 'USD', 'P04'],
    ['INV-104', '50.00', 'USD', 'P05'],
    ['INV-109', '32.00', 'USD', 'P06'],
  ],
}
