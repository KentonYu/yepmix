import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pack, columns, pickTable, ordersSample } from '../src/packing.ts'
import { paginate, stocks } from '../src/packingPages.ts'
import { packingPDF } from '../src/packingPdf.ts'
import { csv } from '../src/data.js'
import { PDFDocument } from 'pdf-lib'

function run(head, rows, filter = true) {
  return pack({ head, rows }, columns(head), filter)
}
const base = ['Order', 'SKU', 'Qty']
const opts = {
  stock: 'Letter',
  mode: 'Both documents',
  store: 'Store',
  address: true,
  note: 'Thank you',
}
const pages = (batch, options = {}) =>
  paginate(
    batch,
    { ...opts, ...options },
    (s) => Array.from(s).length * 0.8,
    (s) => s,
  )
test('preserve IDs, leading zeros, nonadjacent rows, duplicate items and distinct variants', () => {
  const b = run(
    [...base, 'Variant', 'Shipping Name', 'Shipping Zip'],
    [
      ['001', 'M', '01', 'S', 'Lee', '00200'],
      ['1', 'M', '2', 'S', '', ''],
      ['001', 'M', '1', 'M', '', ''],
      ['001', 'M', '1', 'S', '', ''],
    ],
  )
  assert.equal(b.units, 5)
  assert.deepEqual(
    b.orders.map((o) => o.units),
    [3, 2],
  )
  assert.equal(b.orders[0].items.length, 3)
  assert.deepEqual(b.orders[0].address, ['Lee', '00200'])
  assert.deepEqual(
    b.list.map((p) => [p.variant, p.qty]),
    [
      ['M', 1],
      ['S', 4],
    ],
  )
})
test('Shopify status handling filters the entire group even on a later line', () => {
  const head = [
    'Name',
    'Lineitem quantity',
    'Lineitem name',
    'Fulfillment Status',
    'Financial Status',
    'Cancelled at',
    'Lineitem fulfillment status',
    'Lineitem requires shipping',
    'Shipping Name',
  ]
  const rows = [
    ['A', '1', 'AA'],
    ['B', '2', 'BB', 'unfulfilled', 'paid', '', '', 'TRUE', 'Casey'],
    ['C', '1', 'CC', 'partial'],
    ['A', '1', 'AA', '', '', '', 'fulfilled'],
    ['A', '1', 'AA', '', 'refunded'],
    ['D', '1', 'DD', '', '', 'date'],
    ['E', '1', 'EE', '', 'partially_refunded'],
    ['B', '1', 'download', '', '', '', '', 'false'],
    ['B', '1', 'sent', '', '', '', 'fulfilled'],
    ['F', '2', 'FF', 'fulfilled'],
  ]
  const b = run(head, rows)
  assert.deepEqual(b.skipped, ['A', 'C', 'D', 'E', 'F'])
  assert.equal(b.skippedLines, 2)
  assert.equal(b.units, 2)
  assert.deepEqual(b.orders[0].address, ['Casey'])
  assert.equal(run(head, rows, false).units, 12)
  assert.throws(() => run(head, [rows[2]]), /No items/)
})
test('missing order numbers, ambiguous addresses and invalid quantities stop export', () => {
  assert.throws(() => run(base, [['', 'ABC', '1']]), /Record 2.*missing/)
  assert.throws(() => run(base, [['1', '', '1']]), /both empty/)
  assert.throws(() => run(['Order', 'SKU'], [['1', 'P']]), /Select order/)
  for (const v of ['-1', '0', '1.2', '1e1', '1,000', '1000000', ''])
    assert.throws(() => run(base, [['1', 'A', v]]), /Record 2.*whole/)
  assert.throws(
    () =>
      run(
        [...base, 'City'],
        [
          ['1', 'A', '1', 'San Jose'],
          ['1', 'A', '2', 'Lyon'],
        ],
      ),
    /Record 3.*Conflicting/,
  )
  assert.throws(
    () => pack(ordersSample, { ...columns(ordersSample.head), qty: 0 }),
    /different column/,
  )
})
test('shipment and row limits are independent, totals fit the quantity column', () => {
  assert.throws(() => run(base, Array(5001).fill(['A', 'A', '1'])), /5,000/)
  assert.throws(
    () =>
      run(
        base,
        Array.from({ length: 501 }, (_, i) => [String(i), 'A', '1']),
      ),
    /500 orders/,
  )
  const b = run(base, Array(5000).fill(['A', 'A', '999999']))
  assert.equal(b.units, 4999995000)
  const p = pages(b, { mode: 'Pick list', stock: '4 × 6 in' }).pages[0]
  assert.ok(p.lines.some((l) => l.text === '4999995000'))
})
test('pick CSV is formula-safe and excludes customers, prices and notes', () => {
  const b = run(
    [...base, 'Item', 'Shipping Name', 'Price'],
    [['1', '=SUM(A1)', '2', '@test', 'Private', '9.99']],
  )
  const out = csv(pickTable(b))
  assert.match(out, /'=SUM\(A1\),'@test/)
  assert.doesNotMatch(out, /Private|9\.99/)
})
test('localized order headings and no shipping fields in gift mode', () => {
  const b = run(['注文番号', '商品名', '数量', '宛名'], [['A', 'pen', '1', 'Hana']])
  const p = pages(b, { address: false, mode: 'Packing slips' })
  assert.equal(p.pages.length, 1)
  assert.ok(!p.pages[0].lines.some((l) => l.text === 'Hana'))
})
test('check each physical sheet, page boundaries, repeated headers and final note', async () => {
  const b = run(
    [...base, 'Item', 'Recipient'],
    Array.from({ length: 55 }, (_, i) => ['005', String(i), '2', 'Travel kit ' + i, 'Casey']),
  )
  for (const [stock, [width, height]] of Object.entries(stocks)) {
    const plan = pages(b, { stock, mode: 'Packing slips', note: 'Long note '.repeat(14) })
    assert.ok(plan.pages.length >= 2)
    const text = plan.pages.flatMap((p) => p.lines.map((l) => l.text))
    assert.equal(text.filter((l) => l === 'Casey').length, 1)
    assert.equal(
      plan.pages.reduce((s, p) => s + p.boxes.length, 0),
      55,
    )
    assert.ok(plan.pages.at(-1).lines.some((l) => l.text.includes('Long note')))
    for (const p of plan.pages) {
      assert.ok(p.lines.some((l) => l.text.includes('005')))
      for (const l of p.lines) {
        assert.ok(l.x >= plan.pad - 0.001 && l.x + l.width <= width - plan.pad + 0.001)
        assert.ok(l.y >= plan.pad && l.y < height - plan.pad)
      }
    }
    const pdf = await PDFDocument.load(await packingPDF(plan))
    assert.equal(pdf.getPageCount(), plan.pages.length)
    assert.deepEqual(pdf.getPage(0).getSize(), { width, height })
  }
})
test('overlong content is blocked instead of being truncated', () => {
  assert.throws(() => pages(run(base, [['A', 'A'.repeat(501), '1']])), /Text too long/)
})
