import assert from 'node:assert/strict'
import test from 'node:test'
import { defaults, difference, placement, selection } from '../src/pdfBatchPlan.ts'

test('page lists keep explicit order, reject duplicates, invalid and out-of-bounds ranges', () => {
  assert.deepEqual(selection(' ', 3), [0, 1, 2])
  assert.deepEqual(selection('4 - 2,1', 4), [3, 2, 1, 0])
  for (const r of ['0', '-1', 'a', '1,', '2,2', '3-1,2', '1-9999999'])
    assert.throws(() => selection(r, 4), /page range/)
})
test('paper fits preserve aspect, convert margins to points and center the image', () => {
  const fit = placement(960, 480, { ...defaults, paper: 'Letter', margin: 12.7 })
  assert.deepEqual(fit.draw, { x: 36, y: 261, width: 540, height: 270 })
  assert.deepEqual(placement(960, 480, defaults).draw, { x: 0, y: 0, width: 480, height: 240 })
})
test('visual comparison distinguishes darker, lighter, and within-tolerance pixels', () => {
  const before = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 42, 42, 42, 255])
  const after = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 40, 40, 40, 255])
  assert.equal(difference(before, after, 2), 2)
  assert.ok(after[0] > after[2] && after[4] < after[6])
  assert.equal(after[8], after[10])
  assert.equal(difference(before, before.slice(), 0), 0)
})
