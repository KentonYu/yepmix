import { define, table, percent, group, sum, distinct } from '../batch.ts'

export default define(
  'Order Zone $Shipping_paid $Shipping_cost',
  [
    ['A', 'East', 5, 9],
    ['B', 'East', 10, 11],
    ['C', 'West', 0, 8],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    return [
      table(
        'Summary',
        'Zone Orders $Shipping_paid $Shipping_cost $Subsidy Recovery_% $Per_order',
        group(rows, (r) => r[1]).map(([k, g]) => {
          const paid = sum(g, (r) => r[2]),
            cost = sum(g, (r) => r[3])
          return [
            k,
            g.length,
            paid,
            cost,
            cost - paid,
            percent(paid, cost),
            (cost - paid) / g.length,
          ]
        }),
      ),
      table(
        'Details',
        'Order Zone $Subsidy',
        rows.map(([id, zone, a, b]) => [id, zone, b - a]),
      ),
    ]
  },
)
