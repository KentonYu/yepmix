import test from 'node:test'
import assert from 'node:assert/strict'
import { invoice, transactions, extract, warnings, invoiceFields } from '../src/pdfFinance.ts'
import { sheets, initial } from '../src/pdfTables.ts'
import { financeCsv } from '../src/pdfFinanceCsv.ts'
const words = (rows) =>
  rows.flatMap((row, i) =>
    row.flatMap((text, j) =>
      text ? [{ text, x: 30 + 130 * j, y: 25 * i, width: 60, height: 11 }] : [],
    ),
  )
const fields = (lines) => invoice(words(lines.map((t) => [t])), {})[0]?.[1]
const grid = (rows) => ({ rows, include: true, skip: [], source: 0, page: 0 })
test('German invoice with a rate, leading zeros and a signed correction', () => {
  const row = fields([
    'Lieferant: Nord',
    'Rechnungsnummer: 000023',
    'Rechnungsdatum: 01.04.2026',
    'Netto: 1.200,00 €',
    'MwSt. (19%): 228,00 €',
    'Gesamtbetrag: 1.428,00 €',
  ])
  assert.deepEqual(row, ['Nord', '000023', '01.04.2026', 'EUR', '1.200,00', '228,00', '1.428,00'])
  const g = grid([invoiceFields, row])
  assert.equal(warnings(g, 'invoice', '1.234,56'), 0)
  const output = sheets([g], ['a.pdf'], { ...initial, numbers: '1.234,56' }, 4)
  assert.deepEqual(output[0].rows[0], [
    'Nord',
    '000023',
    '01.04.2026',
    'EUR',
    1200,
    228,
    1428,
    'a.pdf',
    1,
  ])
  row[5] = '-228,00'
  assert.equal(warnings(g, 'invoice', '1.234,56'), 1)
})
test('invoice labels split across runs, multiple fields on one line and explicit total before amount due', () => {
  const result = invoice(
    words([
      ['Vendor', 'Office Co'],
      ['Invoice No.', '123456', 'Date', '06/02/26'],
      ['Amount due: $0.00'],
      ['Total: USD 1,230.45'],
    ]),
    {},
  )
  assert.deepEqual(result[0][1], ['Office Co', '123456', '06/02/26', 'USD', '', '', '1,230.45'])
  assert.equal(
    sheets([grid(result[0])], ['file.pdf'], { ...initial, numbers: '1,234.56' }, 4)[0].rows[0][1],
    '123456',
  )
  assert.equal(fields(['Welcome', 'Date: 2024-05-10']), undefined)
})
test('do not guess a total from adjacent values or concatenate two amounts', () => {
  assert.equal(fields(['Invoice # INV-123', 'Total: 100.00 200.00'])[6], '')
  assert.equal(fields(['Facture n° 003', 'Total TTC: 1\u202f240,25 €'])[6], '1240,25')
  assert.equal(fields(['Invoice ID 001', 'Total: - $15.00'])[6], '-15.00')
})
test('field selection overrides detected values even when the selected box is empty', () => {
  const fragments = words([['Supplier: Old', 'New'], ['Invoice # 005'], ['Total: EUR 100.00']])
  const pos = (w) => ({ x: w.x / 200, y: w.y / 100 })
  const { tables } = extract(
    'invoice',
    fragments,
    0.85,
    { Supplier: { x: 0.6, y: 0, w: 0.3, h: 0.2 }, Total: { x: 0.9, y: 0.5, w: 0.08, h: 0.2 } },
    pos,
  )
  assert.deepEqual(tables[0][1], ['New', '005', '', 'EUR', '', '', ''])
  assert.equal(warnings(grid(tables[0]), 'invoice', '1,234.56'), 1)
})
test('relative crop misses page furniture and keeps only the requested two columns', () => {
  const raw = words([
    ['Skip', 'header'],
    ['Code', 'Item', 'Extra'],
    ['0001', 'Apple', '10'],
    ['Skip', 'footer'],
  ])
  const { tables } = extract(
    'tables',
    raw,
    0.85,
    { page: { x: 0, y: 0.2, w: 0.5, h: 0.4 } },
    (w) => ({ x: w.x / 400, y: w.y / 100 }),
  )
  assert.deepEqual(tables, [
    [
      ['Code', 'Item'],
      ['0001', 'Apple'],
    ],
  ])
})
test('continuation pages, reordered credits, repeated headers and missing date warnings', () => {
  const header = ['Datum', 'Buchungstext', 'Haben', 'Soll', 'Saldo']
  const first = transactions(
    words([
      header,
      ['01.02.26', 'Cash', '', '80,00', '250,00'],
      ['No date', 'fee', '', '5', '245'],
      header,
      ['02.02.26', 'Pay', '20,00', '', '265,00'],
    ]),
    0.85,
  )
  assert.equal(first.uncertain, 1)
  assert.equal(first.tables.length, 2)
  assert.deepEqual(first.tables[0][1], ['01.02.26', 'Cash', '80,00', '', '250,00'])
  const second = words([
    ['Report 2'],
    ['Page 1', 'of 2'],
    ['03.02.26', 'Refund', '5,00', '', '270,00'],
  ])
  assert.equal(transactions(second, 0.85).tables.length, 0)
  assert.equal(transactions(second, 0.85, first.layout).tables[0].length, 2)
  assert.deepEqual(transactions(second, 0.85, first.layout).tables[0][1], [
    '03.02.26',
    'Refund',
    '',
    '5,00',
    '270,00',
  ])
})
test('amounts preserve signs and unknown notation is flagged, never inferred from balances', () => {
  const raw = words([
    ['Date', 'Details', 'Amount', 'Balance'],
    ...['+100', '(2.30)', '−5.00', '12.50-', 'unknown'].map((v) => ['1 Jan 2026', 'Card', v, '0']),
  ])
  const result = transactions(raw, 0.85).tables[0]
  assert.deepEqual(
    result.slice(1).map((r) => r[2]),
    ['100', '-2.30', '-5.00', '-12.50', 'unknown'],
  )
  assert.equal(warnings(grid(result), 'bank', '1,234.56'), 1)
})
test('mixed statement headers stay aligned in CSV and spreadsheet formulas stay inert', () => {
  const output = financeCsv([
    { name: 'a', head: ['Date', 'Description', 'Amount'], rows: [['1/2', ' =SUM(1,2)', -5]] },
    {
      name: 'b',
      head: ['Date', 'Description', 'Debit', 'Credit'],
      rows: [['1/3', '"Wire"', '', 45]],
    },
  ])
  assert.equal(
    output,
    '\uFEFF"Date","Description","Amount","Debit","Credit"\r\n"1/2","\' =SUM(1,2)","-5","",""\r\n"1/3","""Wire""","","","45"',
  )
})
