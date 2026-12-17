import { define, table, group, sum, round } from '../batch.ts'

export default define(
  'Campaign $Sales $Cost $Ad_spend #Orders',
  [
    ['A', 600, 300, 120, 10],
    ['B', 400, 350, 100, 5],
    ['A', 400, 200, 80, 10],
  ],
  (rows) => {
    return [
      table(
        'Details',
        'Campaign $Sales $Ad_spend $Profit $CPA ROAS Target_ROAS',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const sales = sum(g, (r) => r[1]),
            margin = sales - sum(g, (r) => r[2]),
            ads = sum(g, (r) => r[3]),
            orders = sum(g, (r) => r[4])
          return [
            k,
            sales,
            ads,
            margin - ads,
            orders ? ads / orders : '',
            ads ? round((100 * sales) / ads) / 100 : '',
            margin > 0 ? round((100 * sales) / margin) / 100 : '',
          ]
        }),
      ),
    ]
  },
)
