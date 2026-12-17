import { define, table, group, sum } from '../batch.ts'

export default define(
  'Order Supplier SKU +Ordered #Received $Unit_cost',
  [
    ['PO1', 'North', 'A', 12, 7, 4],
    ['PO2', 'North', 'B', 10, 10, 5],
    ['PO3', 'South', 'C', 14, 4, 10],
  ],
  (rows) => {
    const open = rows
      .filter((r) => r[3] > r[4])
      .map(([id, s, k, a, b, p]) => ({ id, s, k, n: a - b, v: (a - b) * p }))
    return [
      table(
        'Details',
        'Order Supplier SKU Remaining $Committed',
        open.map((r) => [r.id, r.s, r.k, r.n, r.v]),
      ),
      table(
        'Summary',
        'Supplier Orders Remaining $Committed',
        group(open, (r) => r.s).map(([k, g]) => [
          k,
          new Set(g.map((r) => r.id)).size,
          sum(g, (r) => r.n),
          sum(g, (r) => r.v),
        ]),
      ),
    ]
  },
)
