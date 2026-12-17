import { define, table, percent, group, sum, distinct } from '../batch.ts'

export default define(
  'Order Channel $Sales $Refunds $Product_cost $Shipping_cost $Fees',
  [
    ['1001', 'Shop', 100, 10, 40, 8, 2],
    ['1002', 'Shop', 40, 0, 35, 6, 3],
    ['1003', 'Market', 120, 0, 50, 10, 6],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const lines = rows.map(([id, channel, sales, refund, cost, ship, fees]) => {
      const net = sales - refund,
        spend = cost + ship + fees
      return { id, channel, net, spend, profit: net - spend }
    })
    return [
      table(
        'Details',
        'Order Channel $Net_sales $Cost $Profit Margin_%',
        lines.map((r) => [
          r.id,
          r.channel,
          r.net,
          r.spend,
          r.profit,
          r.net > 0 ? percent(r.profit, r.net) : '',
        ]),
      ),
      table(
        'Summary',
        'Channel Orders $Net_sales $Profit Margin_%',
        group(lines, (r) => r.channel).map(([channel, list]) => {
          const net = sum(list, (r) => r.net),
            profit = sum(list, (r) => r.profit)
          return [channel, list.length, net, profit, net > 0 ? percent(profit, net) : '']
        }),
      ),
    ]
  },
)
