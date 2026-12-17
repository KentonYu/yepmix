import assert from 'node:assert/strict'
import test from 'node:test'
import { utils, write } from '@e965/xlsx'
import { openWorkbook } from '../src/excel.js'
import { analyze, initial, day } from '../src/financeReports.ts'
const run = (mode, head, rows, extra = {}) =>
  analyze(
    mode,
    { head, rows },
    { ...initial(head, '2024-03-01', 'Food = shop\nOther = shop,train'), ...extra },
  ).tables
const age = ['Customer', 'Invoice', 'Due date', 'Balance', 'Currency']
test('aging day boundaries, credits and currencies are independent', () => {
  assert.equal(day('29/02/24', true), day('2024-02-29', false))
  assert.equal(day('2023-02-29', true), null)
  const rows = [0, 1, 30, 31, 60, 61, 90, 91].map((d) => [
    'Elm',
    '00' + d,
    new Date(Date.UTC(2024, 2, 1 - d)).toISOString().slice(0, 10),
    '0.10',
    'USD',
  ])
  rows.push(
    ['Elm', '099', '2024-01-01', '-0.20', 'USD'],
    ['Elm', '099', '2024-01-01', '12.50', 'EUR'],
  )
  const [summary, detail] = run('aging', age, rows)
  assert.deepEqual(summary.rows[0], ['Elm', 'USD', 0.1, 0.2, 0.2, 0.2, 0.1, -0.2, 0.6])
  assert.equal(summary.rows[1].at(-1), 12.5)
  assert.equal(detail.rows[0][6], 0)
  assert.throws(() => run('aging', age, [...rows, rows[0]]), /Duplicate invoice/)
})
test('category priority, currency totals and signed money', () => {
  const [s, d] = run(
    'categories',
    ['Description', 'Credit', 'Debit'],
    [
      ['SHOP', '10', ''],
      ['shop', '', '0.05'],
      ['Missing', '', '5'],
    ],
  )
  assert.deepEqual(s.rows[0], ['Food', '', 2, 10, 0.05, 9.95])
  assert.equal(d.rows[2][3], 'Uncategorized')
  assert.equal(
    run('categories', ['Description', 'Amount'], [['train', '-4,99']], { comma: true })[0]
      .rows[0][5],
    -4.99,
  )
  assert.throws(
    () => run('categories', ['Description', 'Credit', 'Debit'], [['x', '10', '20']]),
    /either/,
  )
  assert.throws(
    () => run('categories', ['Description', 'Amount'], [['a', '4']], { rules: 'bad' }),
    /rules/,
  )
})
test('duplicates check IDs, references, day windows and never drop source records', () => {
  const head = ['Payee', 'Date', 'Amount', 'Invoice', 'Payment ID', 'Currency']
  const rows = [
    ['A', '2024-02-29', '100', '1', 'x', 'USD'],
    [' a ', '2024-03-03', '100', '2', 'y', 'USD'],
    ['A', '2024-04-15', '100', '2', 'z', 'USD'],
    ['B', '2024-05-10', '-1', '3', 'x', 'USD'],
    ['B', '2024-05-10', '-1', '3', 'x', 'EUR'],
  ]
  const [review, all] = run('duplicates', head, rows)
  assert.equal(review.rows.length, 4)
  assert.equal(all.rows.length, 5)
  assert.match(all.rows[0][7], /Repeated ID/)
  assert.match(all.rows[1][7], /Repeated invoice/)
  assert.match(all.rows[1][7], /Similar payment/)
  assert.equal(all.rows[4][7], '')
  assert.doesNotMatch(run('duplicates', head, rows, { window: 2 })[1].rows[1][7], /Similar/)
  const many = run('duplicates', head, Array(10000).fill(rows[0]))
  assert.equal(many[0].rows.length, 10000)
})

test('both Excel calendars give the same leap day for reports without changing other imports', () => {
  for (const date1904 of [false, true]) {
    const book = utils.book_new()
    const sheet = utils.aoa_to_sheet([
      ['Invoice', 'Due date', 'Balance'],
      ['001', date1904 ? 43889 : 45351, 10.25],
    ])
    sheet.B2.z = 'mmm d, yyyy'
    utils.book_append_sheet(book, sheet, 'A')
    book.Workbook = { WBProps: { date1904 } }
    const bytes = write(book, { type: 'buffer', bookType: 'xlsx' })
    const [report] = openWorkbook(bytes, { isoDates: true })
    assert.deepEqual(report.rows[0], ['001', '2024-02-29', '10.25'])
    assert.equal(openWorkbook(bytes)[0].rows[0][1], 'Feb 29, 2024')
  }
})
