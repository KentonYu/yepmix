import { define, table, percent, group, check, distinct } from '../batch.ts'

export default define(
  'SKU $Price Seller $Offer_price',
  [
    ['A', 12, 'Shop1', 8],
    ['A', 12, 'Shop2', 12],
    ['B', 10, 'Shop1', 9],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify([r[0], r[2]]))
    return [
      table(
        'Summary',
        'SKU Sellers $Price $Low $Median $High Price_index',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const p = g[0][1]
          check(g.every((r) => r[1] === p))
          const prices = g.map((r) => r[3]).sort((a, b) => a - b),
            n = g.length
          const median = (prices[Math.floor((n - 1) / 2)] + prices[Math.floor(n / 2)]) / 2
          return [k, n, p, prices[0], median, prices[n - 1], percent(p, median)]
        }),
      ),
    ]
  },
)
