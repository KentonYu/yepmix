import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyStep } from '../src/studio.js'
import { startDates, markDates, dateColumns } from '../src/recordDates.js'
import { transferRows } from '../src/collectionTransfer.js'
import { snapshot } from '../src/localCollections.js'
import { draftMapping } from '../src/importSettings.js'
import { mappedImport } from '../src/importMapping.js'
const input = {
  name: 'a',
  sheet: 'csv',
  head: ['Created At', 'ID', 'Name'],
  rows: [
    ['2020-01-01', '3', 'X'],
    ['2020-01-02', '1', 'Y'],
    ['2020-01-03', '2', 'Z'],
  ],
}
const plan = { ...draftMapping([input]), created: 0 }
const first = Date.UTC(2024, 0, 1)
const t = startDates(input, first, plan)
const next = (before, step, at = first + 1000) =>
  markDates(before, applyStep(before, step), step, at)
test('Edited records and new rows track dates but column properties and no-op updates leave them alone', () => {
  assert.deepEqual(t.dates[1], [Date.UTC(2020, 0, 2), first])
  const step = { op: 'Edit cell', row: 1, col: 'Name', value: 'L' }
  const updated = next(t, step)
  assert.equal(updated.dates[1][1], first + 1000)
  assert.equal(updated.dates[0][1], first)
  assert.deepEqual(next(updated, step, first + 9000).dates, updated.dates)
  const moved = next(updated, { op: 'Move left', col: 'Name' }, first + 3000)
  assert.deepEqual(moved.dates, updated.dates)
  const added = next(updated, { op: 'New record', values: ['', '001', 'Test'] }, first + 3000)
  assert.deepEqual(added.dates.at(-1), [first + 3000, first + 3000])
  assert.deepEqual(snapshot(added, []).table.dates, added.dates)
  assert.deepEqual(snapshot(added, [], false).table.dates, [])
  assert.deepEqual(dateColumns(added).head, [
    'Created At',
    'ID',
    'Name',
    'Created At 2',
    'Updated At',
  ])
})
test('Sort, remove, merge and split retain the right parent date', () => {
  const sorted = next(t, { op: 'Sort', col: 'ID' })
  assert.deepEqual(sorted.dates, [t.dates[1], t.dates[2], t.dates[0]])
  assert.deepEqual(next(sorted, { op: 'Delete rows', ids: [0] }).dates, sorted.dates.slice(1))
  const merged = next(t, {
    op: 'Merge selected',
    row: 2,
    ids: [0, 2],
    remove: true,
    values: ['', '2', 'XZ'],
  })
  assert.deepEqual(merged.dates, [t.dates[1], [t.dates[2][0], first + 1000]])
  const many = next(t, { op: 'Edit cell', row: 0, col: 'Name', value: 'a,b' })
  const split = next(many, { op: 'Split into rows', col: 'Name', comma: true })
  assert.deepEqual(
    split.dates.map((r) => r[0]),
    [t.dates[0][0], ...t.dates.map((r) => r[0])],
  )
})
test('Reject invalid mapped dates when requested and preserve original dates across moves', () => {
  const a = { ...input, rows: [...input.rows, ['2024-02-30', '4', 'wrong']] }
  const { table, preview } = mappedImport([a], { ...plan, reject: true }, true)
  assert.equal(preview.affected, 1)
  assert.equal(table.rows.length, 3)
  const opts = { fields: t.head, ids: [1], move: true }
  const dest = { head: t.head, rows: [] }
  const out = transferRows(t, dest, opts)
  assert.deepEqual(out.destination.dates, [t.dates[1]])
  assert.deepEqual(out.original.dates, [t.dates[0], t.dates[2]])
  assert.deepEqual(
    transferRows(t, dest, { ...opts, move: false }, false, first).destination.dates,
    [[first, first]],
  )
})
