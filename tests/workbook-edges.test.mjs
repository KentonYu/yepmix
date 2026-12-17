import assert from 'node:assert/strict'
import { test } from 'node:test'
import { label, mapping, run } from '../src/batch.ts'

async function load(slug) {
  const job = (await import('../src/jobs/' + slug + '.ts')).default
  return (data, head = job.fields.map(label)) => {
    const rows = data.map((r) => r.map(String))
    const options = mapping(job, head, (v) => v)
    return run(job, { head, rows }, options).tables.map((t) => t.rows)
  }
}

test('Full refunds still show costs and channel margins use aggregate net sales', async () => {
  const calculate = await load('order-profit-report')
  const refunded = ['0001', 'A', 50, 50, 0, 3, 1]
  const [details, summary] = calculate([refunded, ['0002', 'A', 80, 0, 40, 2, 2]])
  assert.deepEqual(details[0], ['0001', 'A', 0, 4, -4, ''])
  assert.deepEqual(summary, [['A', 2, 80, 32, 40]])
  assert.throws(() => calculate([refunded, refunded]), /Record 2/)
})

test('Each order counts once per SKU and pair, with solo purchases in denominators', async () => {
  const calculate = await load('market-basket-analysis')
  const [pairs] = calculate([
    ['1', 'A'],
    ['1', 'B'],
    ['1', 'A'],
    ['2', 'A'],
    ['3', 'B'],
    ['4', 'C'],
  ])
  assert.deepEqual(pairs, [['A', 'B', 1, 25, 50, 50, 1]])
  assert.throws(() => calculate(Array.from({ length: 61 }, (_, i) => ['1', i])), /60 distinct/)
})

test('Retention counts a customer once per month and includes inactive months at the year boundary', async () => {
  const calculate = await load('customer-retention-cohorts')
  const [result] = calculate([
    ['A', '2024-02-29'],
    ['A', '2023-12-29'],
    ['B', '2023-12-31'],
    ['A', '2024-02-01'],
  ])
  assert.deepEqual(result, [
    ['2023-12', 0, 2, 2, 100],
    ['2023-12', 1, 2, 0, 0],
    ['2023-12', 2, 2, 1, 50],
  ])
  assert.throws(() => calculate([['A', '2023-02-29']]), /YYYY-MM-DD/)
})

test('RFM gives equal scores to ties independent of import order', async () => {
  const calculate = await load('rfm-customer-segmentation')
  const [rows] = calculate([
    ['A', '1', '2025-01-01', 50],
    ['B', '2', '2025-01-01', 50],
  ])
  assert.deepEqual(
    rows.map((r) => r[4]),
    ['333', '333'],
  )
})

test('Inter-warehouse transfers never reduce a donor below its target or mix SKUs', async () => {
  const calculate = await load('stock-transfer-planner')
  const [moves, after] = calculate([
    ['A', 'W1', 10, 6],
    ['A', 'W2', 1, 6],
    ['B', 'W2', 20, 3],
  ])
  assert.deepEqual(moves, [['A', 'W1', 'W2', 4]])
  assert.deepEqual(after, [
    ['A', 'W1', 0],
    ['A', 'W2', -1],
    ['B', 'W2', 17],
  ])
})

test('FEFO skips lots expiring on the as-of day and takes the earliest usable stock', async () => {
  const calculate = await load('fefo-batch-allocation')
  const [items, summary] = calculate([
    ['A', '3', '2026-02-10', 8, 3, '2026-01-10'],
    ['A', '2', '2026-01-20', 2, 3, '2026-01-10'],
    ['A', '1', '2026-01-10', 5, 3, '2026-01-10'],
  ])
  assert.deepEqual(
    items.map((r) => r[4]),
    [0, 2, 1],
  )
  assert.deepEqual(summary, [['A', 3, 0, 5]])
})

test('Supplier ties include shipping, minimum quantity and full case constraints', async () => {
  const calculate = await load('supplier-quote-comparison')
  const [details, summary] = calculate([
    ['X', 'A', 10, 2, 11, 6, 1],
    ['X', 'B', 10, 2.5, 1, 5, 0],
  ])
  assert.deepEqual(details, [
    ['X', 'A', 12, 25, 0],
    ['X', 'B', 10, 25, 0],
  ])
  assert.equal(summary.length, 2)
})

test('Three-way match lists both quantity gaps when the billed amount nets to zero variance', async () => {
  const calculate = await load('three-way-invoice-match')
  const [exception, details] = calculate([
    ['P', 'A', 4, 4, 4, 5, 5],
    ['P', 'B', 4, 5, 4, 5, 5],
  ])
  assert.equal(details.length, 2)
  assert.deepEqual(exception, [['P', 'B', 1, -1, 0, 0]])
})

test('The minimum price rounds up and unreachable margins fail validation', async () => {
  const calculate = await load('minimum-selling-prices')
  const [rows] = calculate([['A', 10, 0, 5, 25, 14.28]])
  assert.equal(rows[0][2], 14.29)
  assert.equal(rows[0][3], 0.01)
  assert.throws(() => calculate([['A', 10, 0, 5, 95, 14]]))
})

test('Daily cash balances combine inflows before rolling forward a deficit', async () => {
  const calculate = await load('cash-flow-forecast')
  const [days, gaps] = calculate([
    ['2025-01-02', 6, 0, 1],
    ['2025-01-01', 0, 10, 1],
    ['2025-01-01', 4, 0, 1],
  ])
  assert.deepEqual(days, [
    ['2025-01-01', 1, 4, 10, -5, 5],
    ['2025-01-02', -5, 6, 0, 1, 0],
  ])
  assert.deepEqual(gaps, [['2025-01-01', -5, 5]])
  assert.throws(() =>
    calculate([
      ['2025-01-02', 6, 0, 1],
      ['2025-01-01', 0, 10, 2],
    ]),
  )
})

test('Invoices due today, in 7, 8, 30, and 31 days have unambiguous buckets', async () => {
  const calculate = await load('vendor-payment-calendar')
  const dates = ['2024-12-31', '2025-01-01', '2025-01-08', '2025-01-09', '2025-01-31', '2025-02-01']
  const [summary] = calculate(dates.map((d, i) => ['Vendor', i, d, 2 ** i, '2025-01-01']))
  assert.deepEqual(summary, [['Vendor', 1, 6, 24, 32, 63]])
})

test('Early payment savings stop the day after the discount date', async () => {
  const calculate = await load('early-payment-discounts')
  const [rows] = calculate([
    ['1', 100, 2, '2024-05-05', '2024-06-05', '2024-05-05'],
    ['2', 100, 2, '2024-05-04', '2024-06-05', '2024-05-05'],
  ])
  assert.deepEqual(
    rows.map((r) => r.slice(2, 4)),
    [
      [2, 98],
      [0, 100],
    ],
  )
})

test('Tax on refunds reverses half-cent rounding and preserves zone totals', async () => {
  const calculate = await load('sales-tax-audit')
  const [summary, exceptions] = calculate([
    ['O', 'CA', 0.05, 10, 0.01],
    ['R', 'CA', -0.05, 10, -0.01],
  ])
  assert.deepEqual(summary, [['CA', 0, 0, 0, 0]])
  assert.deepEqual(exceptions, [])
})

test('Balanced vouchers allow split credits but never both directions on one line', async () => {
  const calculate = await load('journal-balance-check')
  const [exceptions] = calculate([
    ['1', 'A', 0.3, 0],
    ['1', 'B', 0, 0.2],
    ['1', 'C', 0, 0.1],
  ])
  assert.deepEqual(exceptions, [])
  assert.throws(() => calculate([['1', 'A', 1, 1]]))
})

test('Last depreciation installment reaches the residual and then stops', async () => {
  const calculate = await load('depreciation-schedule')
  const [items] = calculate([
    ['A', 100, 1, 7, 6],
    ['B', 100, 1, 7, 9],
  ])
  assert.equal(items[0][4], 14.14)
  assert.deepEqual(items[1], ['B', 100, 99, 1, 0, 0])
})

test('Day-weighted revenue uses inclusive dates, leap days and exact total cents', async () => {
  const calculate = await load('revenue-recognition-schedule')
  const [details] = calculate([['A', '2024-02-28', '2024-03-01', 100]])
  assert.deepEqual(details, [
    ['A', '2024-02', 2, 66.67, 33.33],
    ['A', '2024-03', 1, 33.33, 0],
  ])
})

test('Amortization clears principal at zero and positive APR without residual cents', async () => {
  const calculate = await load('loan-amortization-schedule')
  for (const rate of [0, 3.95, 12]) {
    const [details, totals] = calculate([['A', 10000.01, rate, 360]])
    assert.equal(details.at(-1)[5], 0)
    for (const [col, total] of [
      [2, 3],
      [3, 2],
      [4, 1],
    ]) {
      assert.equal(
        details.reduce((a, r) => a + Math.round(r[col] * 100), 0),
        Math.round(totals[0][total] * 100),
      )
    }
  }
})

test('Largest remainder handles a single cent and a zero weight', async () => {
  const calculate = await load('shared-expense-allocation')
  const [items] = calculate([
    ['M', 'X', 0.01, 1],
    ['M', 'Y', 0.01, 2],
    ['M', 'Z', 0.01, 0],
  ])
  assert.deepEqual(
    items.map((r) => r[3]),
    [0, 0.01, 0],
  )
  assert.throws(() => calculate([['M', 'X', 1, 0]]))
})

test('Pivot totals preserve credits and full unpivot retains empty values', async () => {
  const pivot = await load('pivot-table-builder')
  const unpivot = await load('unpivot-spreadsheet')
  assert.deepEqual(
    pivot([
      ['X', 'B', 1],
      ['X', 'A', 2],
      ['X', 'B', -3],
    ])[0],
    [['X', 2, -2, 0]],
  )
  assert.deepEqual(unpivot([['', 1, 2]], ['Price', 'ID', 'Quantity'])[0], [
    ['1', 'Price', ''],
    ['1', 'Quantity', '2'],
  ])
})

test('Invoice gaps are returned as ranges and numbering sequences stay independent', async () => {
  const calculate = await load('missing-invoice-numbers')
  const [gaps, duplicates] = calculate([
    ['A', 3],
    ['A', 100003],
    ['A', 3],
    ['B', 4],
  ])
  assert.deepEqual(gaps, [['A', 4, 100002, 99999]])
  assert.deepEqual(duplicates, [['A', 3, 2]])
})

test('GTIN validation keeps leading zeroes and isolates malformed codes', async () => {
  const calculate = await load('gtin-check-digit-audit')
  const [details, exceptions] = calculate([
    ['A', '036000291452'],
    ['B', '036000291453'],
    ['C', 'XYZ'],
  ])
  assert.equal(details[0][3], '036000291452')
  assert.equal(exceptions[0][3], '036000291452')
  assert.equal(exceptions[1][3], '')
})

test('Flattening a hierarchy detects cycles and missing parents without losing valid paths', async () => {
  const calculate = await load('flatten-category-hierarchy')
  const [details, exceptions] = calculate([
    ['A', 'B', 'Child'],
    ['B', '', 'Root'],
    ['C', 'D', 'Dangling'],
    ['E', 'F', 'Loop'],
    ['F', 'E', 'Loop'],
  ])
  assert.deepEqual(details[0], ['A', 1, 'Root / Child'])
  assert.deepEqual(
    exceptions.map((r) => r[2]),
    ['MISSING', 'CYCLE', 'CYCLE'],
  )
})

test('Pseudonyms are consistent, skip existing IDs and do not replace other cells', async () => {
  const calculate = await load('pseudonymize-spreadsheet')
  const [details] = calculate(
    [
      ['12', 'ID-000001'],
      ['14', 'person'],
      ['16', 'ID-000001'],
    ],
    ['Sales', 'ID'],
  )
  assert.deepEqual(details, [
    ['ID-000002', '12'],
    ['ID-000003', '14'],
    ['ID-000002', '16'],
  ])
})
