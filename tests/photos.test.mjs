import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compress,
  defaults,
  maxBytes,
  names,
  outputSizes,
  placement,
} from '../src/photoSettings.ts'

test('product images fit or crop without stretching and keep focus inside the source', () => {
  const wide = { width: 600, height: 300 },
    square = { width: 200, height: 200 }
  const fit = placement(wide, square, false, 10, 90)
  assert.deepEqual([fit.x, fit.y, fit.width, fit.height], [20, 60, 160, 80])
  assert.ok(placement(wide, square, true, 10, 0).x === 0)
  assert.equal(placement(wide, square, true, 10, 100).x, -200)
  const tall = { width: 300, height: 600 }
  assert.equal(placement(tall, square, true, 0, 25).y, -50)
})
test('output folders are unique and bounded', () => {
  const settings = { ...defaults, sizes: ['Square', 'Custom size'] }
  assert.equal(outputSizes(settings).length, 2)
  for (const width of ['', '63', '4001', '320.1', '2e3', '0xF0'])
    assert.throws(() => outputSizes({ ...settings, width }), /64/)
  assert.throws(() => outputSizes({ ...settings, width: '2048', height: '2048' }), /different/)
  assert.throws(() => outputSizes({ ...settings, sizes: [] }), /at least/)
})
test('ZIP names do not escape, collide across case or extension, or use reserved devices', () => {
  const files = ['red.png', 'Red.jpg', 'RED.webp', 'NUL.png', '../one/x.JPG', 'カップ.png'].map(
    (name) => ({ name }),
  )
  assert.deepEqual(names(files, '', 'jpeg'), [
    'red.jpg',
    'Red-2.jpg',
    'RED-3.jpg',
    '_NUL.jpg',
    'one-x.jpg',
    'カップ.jpg',
  ])
  assert.deepEqual(names(files.slice(0, 2), '../store/tea', 'webp'), [
    'store-tea-001.webp',
    'store-tea-002.webp',
  ])
  assert.equal(names([{ name: 'product.png' }], '', 'png')[0], 'product.png')
})
test('compression chooses the highest fitting quality and fails closed on impossible limits', async () => {
  const encode = async (quality) => new Blob([new Uint8Array(quality * 100)])
  assert.equal((await compress(encode, 85, 6800)).size, 6800)
  assert.equal((await compress(encode, 85, 10000)).size, 8500)
  await assert.rejects(compress(encode, 80, 900), /limit too low/)
  assert.equal(maxBytes({ ...defaults, limit: '80' }), 80000)
  assert.equal(maxBytes({ ...defaults, format: 'png', limit: '80' }), Infinity)
  for (const limit of ['0', '1.4', '50001']) assert.throws(() => maxBytes({ ...defaults, limit }))
})
