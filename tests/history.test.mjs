import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reverseAction, timeline } from '../src/changeHistory.js'
import { processTables } from '../src/studio.js'
const cell = (col, value, row = 0) => ({ op: 'Edit cell', col, row, value })
const t = {
  head: ['Phone', 'City'],
  rows: [
    ['0123', 'Oakland'],
    ['0007', 'NYC'],
  ],
}
const result = ({ steps, cursor }) => processTables([t], {}, steps.slice(0, cursor)).rows[0]

test('Undo and redo unrelated edits in either order with stable times and no row data in labels', () => {
  const log = timeline()
  const phone = cell('Phone', 'phone-test'),
    city = cell('City', 'New York')
  const steps = [phone, city]
  const initial = log(steps, 2)
  assert(!JSON.stringify(initial).includes('phone-test'))
  assert.equal(initial[0].label, 'City')
  const undo = reverseAction(steps, 2, 0)
  assert.deepEqual(result(undo), ['0123', 'New York'])
  const newest = log(undo.steps, undo.cursor)
  assert.equal(newest[0].label, 'City')
  assert.equal(newest[1].at, initial[1].at)
  assert.equal(newest[1].applied, false)
  assert.deepEqual(result(reverseAction(undo.steps, 1, 1)), ['phone-test', 'New York'])
  assert.deepEqual(result(reverseAction(steps, 0, 1)), ['0123', 'New York'])
  assert.deepEqual(steps, [phone, city])
})
test('Block overlapping cells, record edits and unknown dependencies in both directions', () => {
  const first = cell('City', 'l')
  for (const next of [
    cell('City', 'Paris'),
    { op: 'Edit record', row: 0 },
    { op: 'Paste cells', ids: [0, 2], names: ['City'] },
    { op: 'Delete rows', ids: [1] },
    { op: 'Review duplicates' },
    { op: 'Bulk edit', col: 'Phone' },
  ]) {
    const steps = [first, cell('Phone', 'z'), next]
    assert.throws(() => reverseAction(steps, 3, 0), /dependent/)
    assert.throws(() => reverseAction(steps, 0, 2), /dependent/)
    assert.equal(timeline()(steps, 3).at(-1).enabled, false)
    assert.equal(reverseAction(steps, 3, 2).cursor, 2)
  }
  assert.throws(() => reverseAction([first], 1, -1), /Invalid step/)
})
test('Disjoint pasted fields, width changes and edits on other records can move independently', () => {
  const resize = { op: 'Resize column', col: 'City', width: 200 }
  const steps = [
    cell('City', 'Boston'),
    { op: 'Paste cells', names: ['Phone'], ids: [0, 1], values: [['1'], ['2']] },
    cell('City', 'Rome', 1),
    resize,
  ]
  const state = reverseAction(steps, 4, 0)
  assert.deepEqual(result(state), ['1', 'Oakland'])
  assert.throws(() => reverseAction([resize, { ...resize, width: 180 }], 2, 0), /dependent/)
})
test('Unique constraints still protect against non-overlapping changes that reuse the same value', () => {
  const table = { ...t, properties: [{ unique: true }, {}] }
  const steps = [cell('Phone', '999'), cell('Phone', '0123', 1)]
  const previous = processTables([table], {}, steps)
  const undo = reverseAction(steps, 2, 0)
  assert.throws(() => processTables([table], {}, undo.steps.slice(0, undo.cursor)), /Duplicate key/)
  assert.equal(previous.rows[0][0], '999')
})
