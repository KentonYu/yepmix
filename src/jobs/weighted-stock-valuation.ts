import { define, table, group, sum, check } from '../batch.ts'

export default define(
  'SKU +Quantity $Unit_cost #On_hand',
  [
    ['A', 10, 4, 12],
    ['A', 20, 7, 12],
    ['B', 2, 9, 1],
  ],
  (rows) => {
    return [
      table(
        'Summary',
        'SKU Quantity $Cost $Average_cost On_hand $Value',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const stock = g[0][3]
          check(g.every((r) => r[3] === stock))
          const units = sum(g, (r) => r[1]),
            paid = sum(g, (r) => r[1] * r[2])
          check(stock <= units)
          return [k, units, paid, paid / units, stock, (paid / units) * stock]
        }),
      ),
    ]
  },
)
