import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rectangle, rangeText, pasteCells } from '../src/cellRange.js'
import { applyStep } from '../src/studio.js'
const data = {
  head: ['Name', 'Secret', 'Team'],
  rows: [
    ['A', 'x', 'first'],
    ['B', 'y', 'second'],
    ['C', 'z', 'third'],
  ],
  properties: [{ unique: true }, { hidden: true }, {}],
}
const cols = [
  { name: 'Name', j: 0 },
  { name: 'Team', j: 2 },
]
const view = { ids: [2, 0], rows: [data.rows[2], data.rows[0]] }
const box = rectangle([1, 1], [0, 0])
const plan = (text, b = box) => pasteCells(text, view, cols, b)
test('Copy only visible cells and paste back into sorted filtered rows', () => {
  assert.equal(rangeText(view.rows, cols, box), 'C\tthird\r\nA\tfirst')
  const step = plan('"X\tQ"\t"top\nbottom"\r\nY\t\r\n')
  const out = applyStep(data, step)
  assert.deepEqual(out.rows, [
    ['Y', 'x', ''],
    ['B', 'y', 'second'],
    ['X\tQ', 'z', 'top\nbottom'],
  ])
  assert.equal(data.rows[0][0], 'A')
  assert.equal(rangeText(out.rows, cols, box), 'Y\t\r\nB\tsecond')
})
test('Single-value fill, pasted rectangle at a starting cell and export escaping', () => {
  assert.deepEqual(plan('=1+1').values, [
    ['=1+1', '=1+1'],
    ['=1+1', '=1+1'],
  ])
  const step = plan('a\tb\nc\td', rectangle([0, 0], [0, 0]))
  assert.deepEqual(step.ids, [2, 0])
  assert.equal(
    rangeText(
      [
        ['=X', 'private', '+4'],
        ['s\tt', '', '"q"'],
      ],
      cols,
      box,
    ),
    '\'=X\t+4\r\n"s\tt"\t"""q"""',
  )
})
test('No partial updates for invalid shapes, hidden columns, repeated targets or constraint errors', () => {
  assert.throws(() => plan('x\ty'), /do not fit/)
  assert.throws(() => plan('x\ty\nz'), /quotes/)
  assert.throws(() => plan('x\ty\nz\tz\np\tq'), /do not fit/)
  assert.throws(() => plan('a\tb', rectangle([1, 1], [1, 1])), /do not fit/)
  assert.throws(() => applyStep(data, plan('x')), /Duplicate key/)
  assert.throws(() => applyStep(data, { ...plan('x'), names: ['Name', 'Secret'] }), /Check columns/)
  assert.throws(() => applyStep(data, { ...plan('x'), ids: [0, 0] }), /Check rows/)
  assert.deepEqual(data.rows[0], ['A', 'x', 'first'])
})
test('Copying a single blank or trailing blank row preserves its shape', () => {
  const selection = rectangle([0, 0], [1, 0])
  const text = rangeText([['x'], ['']], cols, selection)
  assert.deepEqual(plan(text, selection).values, [['x'], ['']])
  const single = rectangle([0, 0], [0, 0])
  assert.deepEqual(plan(rangeText([['']], cols, single), single).values, [['']])
})
