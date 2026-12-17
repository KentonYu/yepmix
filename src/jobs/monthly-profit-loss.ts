import { define, table, iso, percent, group, sum } from '../batch.ts'

export default define(
  '@Date ~Net_sales ~Product_cost ~Expenses',
  [
    ['2026-01-02', 200, 70, 40],
    ['2026-01-31', 100, 40, 20],
    ['2026-02-01', 50, 30, 40],
  ],
  (rows) => {
    return [
      table(
        'Summary',
        'Month $Net_sales $Product_cost $Gross_profit $Expenses $Operating_profit Margin_%',
        group(rows, (r) => iso(r[0]).slice(0, 7))
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([m, g]) => {
            const sales = sum(g, (r) => r[1]),
              cost = sum(g, (r) => r[2]),
              expenses = sum(g, (r) => r[3]),
              profit = sales - cost - expenses
            return [
              m,
              sales,
              cost,
              sales - cost,
              expenses,
              profit,
              sales > 0 ? percent(profit, sales) : '',
            ]
          }),
      ),
    ]
  },
)
