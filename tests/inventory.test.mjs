import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, analyze } from '../src/inventory.ts'
const run = (mode, head, rows, opts = {}) =>
  analyze(mode, { head, rows }, { ...defaults(mode, head), ...opts }).tables
const stock = [
  'SKU',
  'On hand',
  'Units sold',
  'Due within lead time',
  'Case size',
  'MOQ',
  'Supplier',
  'Unit cost',
  'Currency',
  'Lead time',
]
const abc = ['SKU', 'Revenue', 'Currency']
test('order only at or below the point, subtract confirmed receipts and round to a full case after MOQ', () => {
  const [buy, suppliers, all] = run('reorder', stock, [
    ['001', '8', '60', '4', '6', '40', 'A', '4.25', 'usd', ''],
    ['002', '20', '60', '1', '6', '42', 'A', '3.25', 'USD', '7'],
    ['003', '-2', '30', '0', '4', '0', 'A', '0.10', 'USD', '5'],
    ['004', '0', '0', '0', '4', '40', 'A', '4.00', 'USD', ''],
    ['005', '20', '60', '0', '1', '0', 'B', '1.00', 'USD', '7'],
  ])
  assert.deepEqual(buy.rows, [
    ['A', '001', 42, 6, 40, 4.25, 178.5, 'USD'],
    ['A', '003', 24, 4, 0, 0.1, 2.4, 'USD'],
    ['B', '005', 28, 1, 0, 1, 28, 'USD'],
  ])
  assert.deepEqual(suppliers.rows, [
    ['A', 2, 66, 180.9, 'USD'],
    ['B', 1, 28, 28, 'USD'],
  ])
  assert.deepEqual(
    all.rows.map((r) => r.slice(0, 5)),
    [
      ['001', 42, 4, 20, 48],
      ['002', 0, 10, 20, 48],
      ['003', 24, 0, 8, 22],
      ['004', 0, '', 0, 0],
      ['005', 28, 10, 20, 48],
    ],
  )
})
test('Chinese mapping, fractional demand, no purchases, no price, no phantom orders', () => {
  const [all, buy, summary] = run(
    'reorder',
    ['货号', '库存', '销量'],
    [
      ['01', '3', '1'],
      ['02', '4', '0'],
    ],
  )
  assert.deepEqual(all.rows[0].slice(0, 5), ['01', 0, 90, 1, 1])
  assert.equal(all.money.length, 0)
  assert.equal(buy.rows.length + summary.rows.length, 0)
  const [orders] = run('reorder', stock.slice(0, 3), [['A', '0', '3']], {
    lead: 0,
    safety: 0,
    review: 1,
  })
  assert.equal(orders.rows[0][2], 1)
})
test('ABC aggregates repeated SKUs using cents, exact boundaries, comma decimals and zero sales', () => {
  const [detail, summary] = run(
    'abc',
    abc,
    [
      ['001', '0,45', 'EUR'],
      ['001', '0,35', 'EUR'],
      ['Z', '0', 'EUR'],
      ['B', '0,15', 'EUR'],
      ['C', '0,05', 'EUR'],
    ],
    { comma: true },
  )
  assert.deepEqual(detail.rows, [
    ['001', 'A', 0.8, 'EUR', 80, 80],
    ['B', 'B', 0.15, 'EUR', 15, 95],
    ['C', 'C', 0.05, 'EUR', 5, 100],
    ['Z', 'C', 0, 'EUR', 0, 100],
  ])
  assert.deepEqual(summary.rows[2], ['C', 2, 0.05, 'EUR', 5])
})
test('ambiguous sales columns require a choice regardless of column order', () => {
  for (const head of [
    ['SKU', 'Gross sales', 'Net sales'],
    ['货号', '净销售额', '总销售额'],
  ]) {
    const rows = [['01', '2', '3']]
    assert.equal(defaults('abc', head).map.revenue, -1)
    assert.throws(() => run('abc', head, rows), /required field/)
    assert.equal(run('abc', head, rows, { map: { sku: 0, revenue: 2 } })[0].rows[0][2], 3)
  }
})
test('tie groups never split, crossing grades and custom thresholds', () => {
  const data = [
    ['A', '45'],
    ['B', '45'],
    ['C', '10'],
  ]
  const head = ['SKU', '销售额']
  assert.deepEqual(
    run('abc', head, data)[0].rows.map((r) => r[1]),
    ['A', 'A', 'B'],
  )
  assert.deepEqual(
    run('abc', head, data, { a: 50, ab: 90 })[0].rows.map((r) => r[1]),
    ['A', 'A', 'C'],
  )
})
test('reject invalid columns, mixed currencies, duplicates, invalid units, bad settings and out-of-range costs', () => {
  const basic = stock.slice(0, 3)
  const items = [['A', '4', '2']]
  for (const row of [
    ['', '4', '2'],
    ['B', '5', '-1'],
    ['C', '5.1', '3'],
    ['D', '4', ''],
    ['A', '4', '2'],
  ])
    assert.throws(() => run('reorder', basic, [...items, row]), /Record 2/)
  for (const opts of [
    { period: 0 },
    { review: 1.2 },
    { lead: 3651 },
    { safety: -1 },
    { map: { sku: 0, stock: 0, sold: 1 } },
  ])
    assert.throws(() => run('reorder', basic, items, opts))
  assert.throws(
    () =>
      run('reorder', stock, [
        ['X', '0', '99999999', '0', '1', '0', 'A', '99999999', 'USD', '3650'],
      ]),
    /amount/,
  )
  assert.throws(() => run('reorder', stock.slice(0, 5), [['B', '1', '1', '', '0']]), /case size/)
  assert.throws(() => run('abc', abc, [['X', '0', 'USD']]), /positive/)
  assert.throws(() => run('abc', abc, [['X', '-1', 'USD']]), /amount/)
  assert.throws(
    () =>
      run('abc', abc, [
        ['X', '1', 'USD'],
        ['B', '1', 'CAD'],
      ]),
    /currency/,
  )
  assert.throws(() => run('abc', abc, [['X', '1', 'USD']], { a: 95 }), /percentages/)
  assert.throws(() => run('abc', abc, Array(10001).fill(['x', '1', 'USD'])), /10,000/)
  assert.equal(run('abc', abc, Array(10000).fill(['x', '0.10', 'USD']))[0].rows[0][2], 1000)
})
