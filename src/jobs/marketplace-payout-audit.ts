import { define, table, group, sum, check } from '../batch.ts'

export default define(
  'Settlement Order $Sales $Refunds $Fees $Payout',
  [
    ['P1', 'A', 150, 10, 5, 200],
    ['P1', 'B', 80, 10, 4, 200],
    ['P2', 'C', 45, 0, 5, 40],
  ],
  (rows) => {
    return [
      table(
        'Summary',
        'Settlement Orders $Sales $Refunds $Fees $Expected $Payout $Difference',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const payout = g[0][5]
          check(g.every((r) => r[5] === payout))
          const sales = sum(g, (r) => r[2]),
            refund = sum(g, (r) => r[3]),
            fees = sum(g, (r) => r[4]),
            net = sales - refund - fees
          return [
            k,
            new Set(g.map((r) => r[1])).size,
            sales,
            refund,
            fees,
            net,
            payout,
            payout - net,
          ]
        }),
      ),
    ]
  },
)
