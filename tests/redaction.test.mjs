import test from 'node:test'
import assert from 'node:assert/strict'
import { box, dimensions, pixelChunks, paint } from '../src/redaction.ts'
import { sensitiveLine, regions } from '../src/imageScan.ts'

test('redaction bounds cover fractional edges in either drag direction', () => {
  assert.deepEqual(box({ x: 12.01, y: 15.7 }, { x: 3.5, y: 2.01 }), { x: 3, y: 2, w: 10, h: 14 })
  const line = { text: 'test@example.com', bbox: { x0: 1, y0: 8, x1: 190, y1: 39 } }
  assert.deepEqual(regions([line], 96, 20, 2, 2, false), [{ x: 0, y: 0, w: 96, h: 20 }])
  assert.deepEqual(regions([{ ...line, text: 'hello' }], 96, 20, 2, 2, false), [])
  assert.equal(regions([{ ...line, text: 'hello' }], 96, 20, 2, 2, true).length, 1)
})
test('private text detection includes spaced digits, email, card and ID formats', () => {
  for (const text of [
    'test @ example.com',
    '+1 (202) 555-0148',
    '4111 1111 1111 1111',
    '身份证 11010119900307123X',
    '０９０－１２３４－５６７８',
    'SSN 123-45-6789',
    'IBAN DE89 3704 0044 0532 0130 00',
  ])
    assert.ok(sensitiveLine(text), text)
  for (const text of ['Order #4821', 'Ready to ship', '$48.00', ''])
    assert.equal(sensitiveLine(text), false)
})
test('brush covers fast pointer movement without gaps and never reads source pixels', () => {
  const covered = new Set()
  const ctx = {
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isInteger))
      assert.equal(this.fillStyle, '#000')
      for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) covered.add(i + ',' + j)
    },
  }
  paint(ctx, {
    style: 'Black',
    boxes: [],
    stroke: {
      width: 4,
      points: [
        { x: 0, y: 0 },
        { x: 256, y: 256 },
      ],
    },
  })
  for (let x = 0; x <= 256; x++) assert.ok(covered.has(x + ',' + x))
})
test('read image header dimensions before decoding and reject malformed files', () => {
  assert.deepEqual(
    dimensions(Uint8Array.from([255, 216, 255, 192, 0, 11, 8, 0, 10, 0, 20])),
    [20, 10],
  )
  assert.throws(() => dimensions(new TextEncoder().encode('<svg></svg>')))
  assert.throws(() => dimensions(Uint8Array.from([255, 216, 255, 192])))
  assert.throws(() => pixelChunks(new Uint8Array(28)))
})
test('identical opaque masks fully replace different source pixels inside the selection', () => {
  const box = { x: 3, y: 4, w: 6, h: 5 }
  const render = (color) => {
    const pixels = Array.from({ length: 10 }, () => Array(10).fill(color))
    const ctx = {
      createPattern: () => 13,
      fillRect(x, y, w, h) {
        for (let r = y; r < y + h; r++) pixels[r].fill(this.fillStyle, x, x + w)
      },
    }
    paint(ctx, { pattern: {}, boxes: [box] })
    return pixels
  }
  const a = render(88),
    b = render(34)
  for (let y = 0; y < 10; y++)
    for (let x = 0; x < 10; x++) {
      if (x >= 3 && x < 9 && y >= 4 && y < 9) {
        assert.equal(a[y][x], 13)
        assert.equal(b[y][x], 13)
      } else assert.notEqual(a[y][x], b[y][x])
    }
})

test('sensitive line hints include network addresses, keys and payment numbers', () => {
  for (const sample of [
    'IP 10 . 0 . 0 . 1',
    '2001:db8::1',
    '::1',
    'API Key: DEMOabcdef',
    'Bearer exampletoken',
    '4242 4242 4242 4242',
  ]) assert.equal(sensitiveLine(sample), true, sample)
  for (const sample of ['Order A123', 'Time 12:00:04']) {
    assert.equal(sensitiveLine(sample), false)
  }
})
