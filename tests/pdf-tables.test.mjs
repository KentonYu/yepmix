import test from 'node:test'
import assert from 'node:assert/strict'
import { read, utils } from '@e965/xlsx'
import { detect, initial, sheets, value, validateGrids } from '../src/pdfTables.ts'
import { tableBook } from '../src/pdfTableBook.ts'

const word = (text, x, y, width = 30, height = 10) => ({ text, x, y, width, height })
const line = (cells, y) => cells.flatMap((s, j) => (s ? [word(s, 30 + j * 92, y)] : []))
const grid = (rows, extra = {}) => ({
  rows,
  source: 0,
  page: 0,
  ocr: false,
  include: true,
  skip: [],
  ...extra,
})

test('recover reading order and blank middle cells with slightly staggered baselines', () => {
  const words = [
    word('Statement', 20, 20, 100, 17),
    ...line(['ID', 'Name', 'Qty', 'Total'], 100),
    word('0023', 30, 130),
    word('Paper', 122, 131),
    word('clips', 155, 130),
    word('4', 226, 129, 8),
    word('9.90', 306, 130),
    ...line(['0010', '', '3', '2.40'], 160),
    ...line(['', 'Ink', '', '45.00'], 190),
    word('Page 1', 300, 540),
  ]
  assert.deepEqual(detect(words.reverse()), [
    [
      ['ID', 'Name', 'Qty', 'Total'],
      ['0023', 'Paper clips', '4', '9.90'],
      ['0010', '', '3', '2.40'],
      ['', 'Ink', '', '45.00'],
    ],
  ])
})
test('separate tables by page whitespace and keep totals aligned to the right', () => {
  const table = detect([
    ...line(['Name', 'Units', 'Cost'], 10),
    ...line(['A', '1', '123.45'], 30),
    word('Total', 30, 50),
    word('12.50', 209, 50, 35),
    ...line(['Tax', 'Rate'], 175),
    ...line(['VAT', '20%'], 195),
  ])
  assert.equal(table.length, 2)
  assert.deepEqual(table[0].at(-1), ['Total', '', '12.50'])
  assert.deepEqual(table[1], [
    ['Tax', 'Rate'],
    ['VAT', '20%'],
  ])
  assert.deepEqual(detect([word('No table', 5, 10), word('just prose', 5, 25)]), [])
})
test('spacing controls separate narrow columns and keep glyph runs together', () => {
  const tight = [0, 1].flatMap((n) => [
    word('A', 0, n * 15, 5),
    word('B', 5, n * 15, 5),
    word('C', 16, n * 15, 5),
  ])
  assert.deepEqual(detect(tight, 0.45), [
    [
      ['AB', 'C'],
      ['AB', 'C'],
    ],
  ])
  assert.deepEqual(detect(tight, 1.5), [])
})
test('numeric conversion respects locale, signs, identifiers and Excel precision', () => {
  for (const format of ['1,234.56', '1.234,56']) {
    for (const s of [
      '001',
      '00000000003',
      '1234567890123456',
      '-00012',
      '2026-01-02',
      '-',
      '23%',
      '=2+3',
      '1e9',
      '',
      'USD 15',
    ])
      assert.equal(value(s, format), s)
  }
  assert.equal(value('-1.234,56', '1.234,56'), -1234.56)
  assert.equal(value('1,234.56', '1,234.56'), 1234.56)
  assert.equal(value('0.04', '1,234.56'), 0.04)
  assert.equal(value('12,34', '1,234.56'), '12,34')
  assert.equal(value('1.234,56', '1,234.56'), '1.234,56')
  assert.equal(value('1,234.56', 'Text'), '1,234.56')
})
test('combine only identical headers in order, preserve duplicates and trace each row', () => {
  const files = ['a.pdf', 'b.pdf']
  const rows = [
    ['Code', 'Amount'],
    ['001', '6.20'],
    ['001', '6.20'],
  ]
  const groups = [
    grid(rows),
    grid(rows, { source: 1, page: 3, skip: [2] }),
    grid([
      ['Amount', 'Code'],
      ['5.50', '0002'],
    ]),
    grid(rows, { include: false }),
  ]
  const out = sheets(groups, files, { ...initial, numbers: '1,234.56' })
  assert.equal(out.length, 2)
  assert.deepEqual(out[0].rows, [
    ['001', 6.2, 'a.pdf', 1],
    ['001', 6.2, 'a.pdf', 1],
    ['001', 6.2, 'b.pdf', 4],
  ])
  assert.deepEqual(out[1].head, ['Amount', 'Code', 'Source PDF', 'Source page'])
  assert.equal(sheets(groups, files, { ...initial, combine: false }).length, 3)
  const plain = sheets(groups, files, { ...initial, header: false, trace: false })
  assert.deepEqual(plain[0].head, ['Column 1', 'Column 2'])
  assert.deepEqual(plain[0].rows, rows)
  assert.equal(plain.length, 3)
})
test('exclude unchecked rows before reading headers and block empty downloads', () => {
  const rows = [
    ['Report', 'title'],
    ['Code', 'Value'],
    ['123', '4'],
  ]
  const result = sheets([grid(rows, { skip: [0] })], ['x.pdf'], { ...initial, trace: false })
  assert.deepEqual(result[0].head, rows[1])
  assert.throws(() => sheets([grid(rows, { skip: [1, 2] })], [], initial), /data row/)
  assert.throws(() => sheets([grid(rows, { include: false })], [], initial), /at least one/)
  assert.throws(() => validateGrids(Array(301).fill(grid(rows))), /fewer tables/)
  assert.throws(() => validateGrids([grid([['x'.repeat(32768)]])]), /fewer tables/)
  assert.throws(
    () =>
      detect(
        [0, 1].flatMap((n) => Array.from({ length: 101 }, (_, i) => word('a', i * 70, n * 15))),
      ),
    /fewer tables/,
  )
})
test('XLSX round trip retains Unicode, numeric types, blank cells and inert formulas', () => {
  const rows = [
    ['顧客', 'Code', 'Amount', 'Note'],
    ['東京', '0078', '1.234,56', '=SUM(A1:A2)'],
    ['Lyon', '', '0,35', '+1'],
  ]
  const out = tableBook(sheets([grid(rows)], ['=1.pdf'], { ...initial, numbers: '1.234,56' }))
  const parsed = read(out, { type: 'array' }).Sheets['Table 1']
  assert.deepEqual(utils.sheet_to_json(parsed, { header: 1, defval: '' })[1], [
    '東京',
    '0078',
    1234.56,
    '=SUM(A1:A2)',
    '=1.pdf',
    1,
  ])
  assert.equal(parsed['!autofilter'].ref, 'A1:F3')
  assert.equal(parsed.C2.t, 'n')
  assert.equal(parsed.B2.t, 's')
  assert.equal(parsed.D2.f, undefined)
  assert.equal(parsed.E2.f, undefined)
})
test('keep debit and credit separate even if no line uses both columns', () => {
  const rows = [
    ['A', '10', '', '100'],
    ['B', '', '42', '142'],
    ['C', '12', '', '130'],
    ['D', '', '90', '220'],
  ]
  assert.deepEqual(detect(rows.flatMap((r, i) => line(r, 20 * i))), [rows])
})
