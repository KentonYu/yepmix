import { test } from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { transferRows } from '../src/collectionTransfer.js'
const a = {
  head: ['Code', 'Name'],
  rows: [
    ['01', 'Amy'],
    ['2', 'Ben'],
    ['2.00', 'Cal'],
    ['3', 'D'],
    ['4', 'E'],
  ],
  properties: [null, { hidden: true }],
}
const b = {
  head: ['Label', 'Quantity'],
  rows: [['Known', '1']],
  types: [null, 'Number'],
  properties: [null, { unique: true, enforce: true }],
}
const option = { fields: ['Quantity', 'Label'], ids: [0, 1, 2, 3, 4], move: true }
test('Move maps all columns including hidden fields and skips every participant in a unique conflict', async () => {
  const { summary, destination, original } = transferRows(a, b, option, true)
  assert.equal(summary.blocked, 3)
  assert.equal(summary.ready, 2)
  assert.deepEqual(original.rows, a.rows.slice(0, 3))
  assert.deepEqual(destination.rows, [
    ['Known', '1'],
    ['D', '3'],
    ['E', '4'],
  ])
  assert.deepEqual(
    Papa.parse(await summary.report.text(), { header: true }).data.map((r) => r.Value),
    ['01', '2', '2.00'],
  )
  assert.equal(a.rows.length, 5)
  assert.equal(b.rows.length, 1)
})
test('Reject invalid targets and destructive omissions, allow partial copy', () => {
  for (const fields of [
    ['', ''],
    ['Quantity', ''],
    ['Label', 'Label'],
    ['bad', 'Label'],
  ]) {
    assert.throws(() => transferRows(a, b, { ...option, fields }))
  }
  for (const ids of [[2, 2], [], [8]]) assert.throws(() => transferRows(a, b, { ...option, ids }))
  const out = transferRows(a, b, { ...option, fields: ['', 'Label'], ids: [2, 0], move: false })
  assert.equal(out.original, a)
  assert.deepEqual(out.destination.rows.slice(1), [
    ['Cal', ''],
    ['Amy', ''],
  ])
})
test('Type violations keep original records intact, report is formula-safe and preview agrees with commit', async () => {
  const source = {
    ...a,
    rows: [
      ['=X', 'A'],
      ['9', 'B'],
    ],
  }
  const opts = { ...option, ids: [0, 1] }
  const out = transferRows(source, b, opts, true, 1000)
  assert.equal(out.summary.ready, 1)
  assert.match(await out.summary.report.text(), /'=X/)
  assert.deepEqual(out.original.rows, [['=X', 'A']])
  assert.deepEqual(transferRows(source, b, opts, false, 1000).destination, out.destination)
})
