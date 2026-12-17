import { define, table, group, sum, round } from '../batch.ts'

export default define(
  'Category $Sales $Cost $Opening_stock $Closing_stock',
  [
    ['X', 1200, 800, 180, 220],
    ['Y', 850, 650, 300, 100],
  ],
  (rows) => {
    return [
      table(
        'Summary',
        'Category $Gross_profit $Average_stock GMROI Turnover',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const profit = sum(g, (r) => r[1] - r[2]),
            cost = sum(g, (r) => r[2]),
            avg = sum(g, (r) => r[3] + r[4]) / 2
          return [
            k,
            profit,
            avg,
            avg ? round((100 * profit) / avg) / 100 : '',
            avg ? round((100 * cost) / avg) / 100 : '',
          ]
        }),
      ),
    ]
  },
)
