import { define, table, percent, group, sum, round } from '../batch.ts'

export default define(
  'Category Supplier $Amount',
  [
    ['Paper', 'A', 200],
    ['Paper', 'B', 100],
    ['Paper', 'A', 100],
  ],
  (rows) => {
    return [
      table(
        'Details',
        'Category Supplier $Amount Spend_% Cumulative_%',
        group(rows, (r) => r[0]).flatMap(([k, g]) => {
          const total = sum(g, (r) => r[2])
          let running = 0
          return group(g, (r) => r[1])
            .map(([s, l]) => ({ s, v: sum(l, (r) => r[2]) }))
            .sort((a, b) => b.v - a.v)
            .map(({ s, v }) => [k, s, v, percent(v, total), percent((running += v), total)])
        }),
      ),
      table(
        'Summary',
        'Category Suppliers $Amount HHI',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const vendors = group(g, (r) => r[1]),
            total = sum(g, (r) => r[2])
          return [
            k,
            vendors.length,
            total,
            total ? round(sum(vendors, ([, l]) => (sum(l, (r) => r[2]) / total) ** 2) * 10000) : '',
          ]
        }),
      ),
    ]
  },
)
