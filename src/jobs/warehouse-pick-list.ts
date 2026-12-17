import { define, table, group, sum } from '../batch.ts'

export default define(
  'Order Bin SKU +Quantity',
  [
    ['O1', 'B2', 'M', 2],
    ['O2', 'A1', 'P', 3],
    ['O3', 'A1', 'P', 5],
  ],
  (rows) => {
    const sorted = rows
      .slice()
      .sort(
        (a, b) =>
          a[1].localeCompare(b[1], undefined, { numeric: true }) || a[2].localeCompare(b[2]),
      )
    return [
      table(
        'Summary',
        'Bin SKU Quantity Orders',
        group(sorted, (r) => JSON.stringify([r[1], r[2]])).map(([, g]) => [
          g[0][1],
          g[0][2],
          sum(g, (r) => r[3]),
          new Set(g.map((r) => r[0])).size,
        ]),
      ),
      table(
        'Details',
        'Bin SKU Order Quantity',
        sorted.map(([o, b, s, q]) => [b, s, o, q]),
      ),
    ]
  },
)
