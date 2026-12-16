import { test } from 'node:test'
import assert from 'node:assert/strict'
import { utils, write } from '@e965/xlsx'
import Papa from 'papaparse'
import { encode, loadTables, processTables } from '../src/studio.js'
import { mappedImport } from '../src/importMapping.js'
import { draftMapping, mappingIssue } from '../src/importSettings.js'
import { suggestions } from '../src/columnSchema.js'

const make = (head, rows, name = 'a.csv') => ({
  head,
  rows,
  name,
  sheet: 'CSV',
  guesses: suggestions({ head, rows }),
})
test('Match unique normalized headers across sources without collapsing ambiguous names', () => {
  const plan = draftMapping([
    { head: ['Order ID', '名 前', 'A.B', 'AB', 'X', '!'] },
    { head: ['order-id', '名前', 'a_b', 'x', 'X', '?'] },
  ])
  assert.deepEqual(plan.maps, [
    [0, 1, 2, 3, 4, 5],
    [0, 1, 6, 7, 4, 8],
  ])
  assert.equal(mappingIssue(plan), undefined)
  plan.maps[1][5] = 0
  assert.equal(mappingIssue(plan), 'Check columns')
  plan.maps[1].fill(-1)
  assert.match(mappingIssue(plan), /per file/)
  plan.fields[1].name = ' Order ID '
  assert.match(mappingIssue(plan), /unique/)
})
test('Type guesses only sample 100 rows, issue checking covers every value, invalid rows can be kept or skipped', async () => {
  const input = make(
    ['ID', 'Amount', 'Active'],
    [...Array(100).fill(['001', '+2.00', 'Checked']), ['002', '=1+1', 'maybe']],
  )
  const mapping = draftMapping([input])
  const { table, preview } = mappedImport([input], mapping, true)
  assert.deepEqual(table.types, [null, 'Number', 'Checkbox'])
  assert.deepEqual(table.rows[0], ['001', '2.00', 'TRUE'])
  assert.deepEqual(table.rows[100], input.rows[100])
  assert.deepEqual(table.importSummary, { total: 101, accepted: 101, issues: 2, affected: 1 })
  assert.equal(preview.rows.length, 5)
  assert.equal(preview.examples[0][2], '101')
  const report = Papa.parse(await mappedImport([input], mapping, 'report').preview.report.text(), {
    header: true,
  }).data
  assert.equal(report[0].Value, "'=1+1")
  assert.equal(report[1].Type, 'Checkbox')
  const out = processTables([input], { mapping: { ...mapping, reject: true } }, [])
  assert.equal(out.rows.length, 100)
  assert.deepEqual(input.rows[0], ['001', '+2.00', 'Checked'])
})
test('Map renamed columns and preserve valid dates, text identifiers, booleans and exact numbers when exported', async () => {
  const a = make(
    ['SKU', 'Price', 'Live', 'At', 'Note'],
    [['001', '5.5', 'Yes', '2024-01-01T04:30+01:00', 'secret']],
  )
  const b = make(['price', 'sku', 'Active', 'Other'], [['.30', '002', '0', 'new']], 'b.csv')
  const mapping = draftMapping([a, b])
  mapping.fields[1].name = 'Amount'
  mapping.maps[0][4] = -1
  mapping.maps[1][2] = 2
  mapping.source = true
  const out = processTables([a, b], { mapping }, [])
  const json = JSON.parse(new TextDecoder().decode(await encode(out, { format: 'json' })))
  assert.deepEqual(json[0], {
    SKU: '001',
    Amount: 5.5,
    Live: true,
    At: '2024-01-01T03:30:00.000Z',
    Other: '',
    'Source file': 'a.csv',
  })
  assert.deepEqual(json[1], {
    SKU: '002',
    Amount: 0.3,
    Live: false,
    At: null,
    Other: 'new',
    'Source file': 'b.csv',
  })
  assert.equal(out.rows[1][1], '0.30')
})
test('Reject bad dates with a row report even if no rows are accepted and validate the expanded schema', () => {
  const a = make(['Date'], [['2025-02-29']])
  const mapping = draftMapping([a])
  mapping.fields[0].type = 'Date only'
  mapping.reject = true
  const out = mappedImport([a], mapping, true)
  assert.equal(out.preview.accepted, 0)
  assert.equal(out.preview.issues, 1)
  mapping.fields[0].type = 'fake'
  assert.throws(() => mappedImport([a], mapping), /Check columns/)
  const t = make(
    Array.from({ length: 100 }, (_, i) => 'c' + i),
    [Array(100).fill('')],
  )
  assert.throws(() => mappedImport([t], { ...draftMapping([t]), source: true }), /unique/)
})
test('Workbook formats, sheet selection, headerless data and skipped report titles', async () => {
  const book = utils.book_new()
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([['report'], ['SKU', 'Qty'], ['001', 12]]),
    'Sales',
  )
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['10', 'red'],
      ['20', 'blue'],
    ]),
    'Colors',
  )
  for (const bookType of ['xls', 'xlsx', 'xlsb', 'xlsm', 'ods']) {
    const file = new File([write(book, { type: 'array', bookType })], 'test.' + bookType)
    const [[sales]] = await loadTables([file], { skip: 1 })
    assert.deepEqual(sales.head, ['SKU', 'Qty'], bookType)
    assert.deepEqual(sales.rows, [['001', '12']], bookType)
    const [[, colors]] = await loadTables([file], { headers: 0 })
    assert.deepEqual(colors.head, ['Column 1', 'Column 2'])
    assert.deepEqual(colors.rows, [
      ['10', 'red'],
      ['20', 'blue'],
    ])
  }
})
