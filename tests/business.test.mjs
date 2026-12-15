import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/calculations.ts'
import { compare, merge, originals, exportsByMonth, asCsv } from '../src/tables.ts'
import { parse } from '../src/csv.ts'
test('merge matches by header, outputs a single BOM and preserves duplicates', async () => {
  const table = merge([...exportsByMonth, exportsByMonth[0]])
  const data = parse(new Uint8Array(await asCsv(table).arrayBuffer()))
  assert.equal(data.rows.length, 6)
  assert.deepEqual(data.rows[2], ['00003', 'East', '18.00'])
  assert.deepEqual(data.rows[0], data.rows[4])
  assert.deepEqual(data.header, exportsByMonth[0].header)
  assert.throws(() => merge([originals[0], exportsByMonth[0]]), /Column names/)
})
test('match Excel rows by unique key regardless of order', () => {
  const [a, b] = originals
  const reordered = { header: b.header.toReversed(), rows: b.rows.map((r) => r.toReversed()) }
  const r = compare(a, reordered, 'SKU')
  assert.deepEqual(r.counts, { changed: 1, removed: 1, added: 1, unchanged: 1 })
  assert.deepEqual(r.rows, [
    ['Changed', 'A01', 'Stock', '12', '15'],
    ['Removed', 'A03', '', '', ''],
    ['Added', 'A04', '', '', ''],
  ])
  assert.equal(compare(a, { ...a, rows: a.rows.toReversed() }, 'SKU').rows.length, 0)
  for (const value of ['', '   ', 'A01'])
    assert.throws(() => compare(a, { ...b, rows: [...b.rows, [value, 'x', '0']] }, 'SKU'), /unique/)
})
test('margin, markup, losses and invalid inputs', () => {
  const margin = (...v) => calculate('margin-calculator', v, 'USD').map((row) => row[1])
  assert.deepEqual(margin('60', '100'), ['40.00%', 'USD 40.00', '66.67%'])
  assert.deepEqual(margin('0', '100'), ['100.00%', 'USD 100.00', 'Undefined'])
  assert.equal(margin('10', '8')[0], '-25.00%')
  for (const bad of ['0', '-1', '', 'NaN', '1E9']) assert.throws(() => margin('5', bad))
})
test('compare unit prices before rounding', () => {
  const result = (...v) => calculate('unit-price-calculator', v, 'GBP').map((row) => row[1])
  assert.deepEqual(result('12', '6', '18', '10'), ['Pack B', 'GBP 2.0000', 'GBP 1.8000', '10.00%'])
  assert.equal(result('10', '2', '25', '5')[0], 'Equal price')
  assert.equal(result('1', '100000', '1', '90000')[0], 'Pack A')
  assert.throws(() => result('2', '0', '1', '2'))
})
test('discount boundaries and decimal rounding', () => {
  const sale = (...v) => calculate('discount-calculator', v, 'AUD')[0][1]
  assert.equal(sale('80', '25'), 'AUD 60.00')
  assert.equal(sale('9.99', '50'), 'AUD 5.00')
  assert.equal(sale('90', '100'), 'AUD 0.00')
  assert.throws(() => sale('100', '101'))
})
