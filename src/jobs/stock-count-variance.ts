import { define, table, group, sum, distinct } from '../batch.ts'

export default define(
  'Warehouse SKU #Book_stock #Counted $Unit_cost',
  [
    ['A', 'X', 20, 17, 4.5],
    ['A', 'Y', 10, 12, 6],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    const delta = rows.map(([w, s, a, b, c]) => ({ w, s, a, b, q: b - a, v: (b - a) * c }))
    return [
      table(
        'Details',
        'Warehouse SKU Book_stock Counted Difference $Value',
        delta.map((r) => [r.w, r.s, r.a, r.b, r.q, r.v]),
      ),
      table(
        'Summary',
        'Warehouse $Shortage $Surplus $Difference',
        group(delta, (r) => r.w).map(([k, g]) => [
          k,
          sum(g, (r) => Math.max(-r.v, 0)),
          sum(g, (r) => Math.max(0, r.v)),
          sum(g, (r) => r.v),
        ]),
      ),
    ]
  },
)
