import { define, table, percent, group, sum } from '../batch.ts'

export default define(
  'Supplier SKU +Quantity $Standard $Actual',
  [
    ['A', 'P1', 40, 2, 2.1],
    ['B', 'P2', 5, 12, 11],
  ],
  (rows) => {
    const lines = rows.map(([vendor, sku, n, s, a]) => ({
      vendor,
      sku,
      b: n * s,
      c: n * a,
      d: n * (a - s),
    }))
    return [
      table(
        'Details',
        'Supplier SKU $Standard_total $Actual_total $Difference Change_%',
        lines.map((r) => [r.vendor, r.sku, r.b, r.c, r.d, percent(r.d, r.b)]),
      ),
      table(
        'Summary',
        'Supplier $Standard_total $Actual_total $Difference',
        group(lines, (r) => r.vendor).map(([v, g]) => [
          v,
          sum(g, (r) => r.b),
          sum(g, (r) => r.c),
          sum(g, (r) => r.d),
        ]),
      ),
    ]
  },
)
