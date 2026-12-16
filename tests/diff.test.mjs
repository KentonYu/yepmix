import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { diffPlan, diffView, diffCsv, diffTable } from '../src/diffRows.js'
import { suggestDiff } from '../src/diffSettings.js'
import { processTables } from '../src/studio.js'

const a = {
  head: ['Store', 'ID', 'Price', 'Note', 'Legacy'],
  rows: [
    ['A', '01', '10', 'red', 'original'],
    ['B', '01', '2', 'null', ''],
    ['C', '02', '9', 'blue', ''],
  ],
}
const b = {
  head: ['id', 'Shop', 'Cost', 'Note', 'Extra'],
  rows: [
    ['01', 'B', '2', 'N/A', 'new'],
    ['01', 'A', '12', ' RED ', 'x'],
    ['03', 'D', '3', 'yellow', 'y'],
  ],
}
const comparison = {
  ...suggestDiff(a.head, b.head),
  columns: ['Shop', 'id', 'Cost', 'Note', ''],
  keys: ['ID', 'Store'],
  fold: true,
  trim: true,
  nulls: true,
}
const output = { filter: 'All rows', report: 'Side by side', delimiter: ';' }
const parse = async (p, o = output) =>
  Papa.parse(await diffCsv(p, o).text(), { delimiter: o.delimiter, header: true })
test('Map exact names before unique insensitive matches and avoid ambiguous or nonexistent suggestions', () => {
  assert.deepEqual(suggestDiff(a.head, b.head).columns, ['', 'id', '', 'Note', ''])
  assert.deepEqual(suggestDiff(a.head, b.head).keys, ['ID'])
  assert.deepEqual(suggestDiff(['ID', 'Id'], ['id']).columns, ['', ''])
  assert.deepEqual(suggestDiff(['ID', 'id'], ['id']).columns, ['', 'id'])
  assert.deepEqual(suggestDiff(['X'], ['Y']).keys, [])
})
test('Join on composite keys and preserve raw values and both source positions in the full report', async () => {
  const p = diffPlan(a, b, comparison)
  assert.deepEqual(p.counts, { Added: 1, Changed: 1, Removed: 1, Unchanged: 1 })
  const { data, errors } = await parse(p)
  assert.deepEqual(errors, [])
  assert.deepEqual(
    data.map((r) => [r.Status, r['Original row'], r['Updated row']]),
    [
      ['Changed', '1', '2'],
      ['Unchanged', '2', '1'],
      ['Removed', '3', ''],
      ['Added', '', '3'],
    ],
  )
  assert.deepEqual(
    [data[0]['Original · Legacy'], data[0]['Updated · Extra'], data[0]['Updated · Note']],
    ['original', 'x', ' RED '],
  )
  assert.equal(data[0]['Changed fields'], 'Price')
  assert.equal(data[0].Key, '["01","A"]')
  assert.equal(diffView(p).rows[0].key, 'ID · 01  /  Store · A')
  assert.equal(diffView(p, { filter: 'Added' }).rows[0].l, null)
  assert.equal(diffView(p, { filter: 'Changed' }).rows[0].values.filter((x) => x.at(-1)).length, 1)
  assert.equal(diffView(diffPlan(a, b, { ...comparison, join: 'Left join' })).total, 2)
  assert.equal(diffView(diffPlan(a, b, { ...comparison, join: 'Inner join' })).total, 1)
  assert.equal(diffView(diffPlan(a, b, { ...comparison, nulls: false })).total, 4)
  assert.deepEqual(
    processTables([b, a], { diff: true, reverse: true, comparison, output }, []).rows,
    diffTable(p, output).rows,
  )
})
test('Reject blank or duplicate keys after normalization, repeated mapping and invalid shapes', () => {
  assert.throws(
    () => diffPlan(a, b, { ...comparison, keys: ['ID'] }),
    /Record 2.*Original has duplicate/,
  )
  assert.throws(
    () => diffPlan(a, { ...b, rows: [b.rows[0], b.rows[0]] }, comparison),
    /Record 2.*Updated has duplicate/,
  )
  assert.throws(
    () => diffPlan(a, { ...b, rows: [['N/A', 'A', '5', '', '']] }, comparison),
    /Updated contains a blank/,
  )
  assert.throws(() =>
    diffPlan(a, b, { ...comparison, columns: ['Shop', 'id', 'Cost', 'Cost', ''] }),
  )
  assert.throws(() => diffPlan(a, b, { ...comparison, keys: ['Legacy'] }))
  assert.throws(() => diffPlan(a, b, { ...comparison, join: 'right' }))
})
test('Composite keys with embedded punctuation are unambiguous and full rows consume repeated matches once', () => {
  const t = {
    head: ['X', 'Y'],
    rows: [
      ['a|b', 'c'],
      ['a', 'b|c'],
    ],
  }
  const o = { ...suggestDiff(t.head, t.head), keys: t.head }
  assert.equal(diffPlan(t, t, o).counts.Unchanged, 2)
  const left = { ...t, rows: [t.rows[0], t.rows[1], t.rows[0], t.rows[0]] }
  const right = { ...t, rows: [t.rows[0], t.rows[0], ['x', 'y']] }
  const p = diffPlan(left, right, { ...o, full: true })
  assert.deepEqual(
    p.rows.map((r) => [r.l, r.r]),
    [
      [0, 0],
      [1, null],
      [2, 1],
      [3, null],
      [null, 2],
    ],
  )
  assert.deepEqual(p.counts, { Added: 1, Changed: 0, Removed: 2, Unchanged: 2 })
})
test('Reports contain all pages, retain quoted text and protect formula-like values in every chunk', async () => {
  const rows = Array.from({ length: 1031 }, (_, i) => [String(i), 'a;"b"\nc', String(i)])
  const left = { head: ['ID', 'A', 'B'], rows }
  const right = { ...left, rows: rows.map(([key]) => [key, '=SUM(1)', 'new']) }
  const p = diffPlan(left, right, suggestDiff(left.head, right.head))
  assert.equal(diffView(p, { page: 103 }).rows.length, 1)
  const cells = await parse(p, { ...output, filter: 'Changed', report: 'Cell changes' })
  assert.equal(cells.data.length, 2062)
  assert.equal(cells.data[1000].Updated, "'=SUM(1)")
  assert.equal(cells.data[1000].Original, 'a;"b"\nc')
  const summary = await parse(p, { ...output, report: 'Row summary', delimiter: '\t' })
  assert.equal(summary.data.length, 1031)
  assert.equal(summary.data[0]['Changed fields'], 'A, B')
  assert.throws(() => diffView(p, { page: 104 }))
  assert.throws(() => diffCsv(p, { ...output, delimiter: '\r' }))
})
test('Preview clipping leaves the report intact and a wide report can be downloaded even when it cannot be edited', async () => {
  const t = {
    head: Array.from({ length: 51 }, (_, i) => 'C' + i),
    rows: [Array(51).fill('a'.repeat(700))],
  }
  const p = diffPlan(t, t, suggestDiff(t.head, t.head))
  assert.equal(diffView(p, { filter: 'All rows' }).rows[0].values[0][2].length, 513)
  assert.throws(() => diffTable(p, output))
  assert.equal((await parse(p)).data[0]['Original · C0'].length, 700)
})
