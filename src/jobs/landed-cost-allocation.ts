import { define, table, group, sum, check, round } from '../batch.ts'

export default define(
  'Shipment SKU +Quantity $Goods $Freight $Duty',
  [
    ['F1', 'A', 10, 100, 20, 10],
    ['F1', 'B', 4, 200, 20, 10],
  ],
  (rows) => {
    return [
      table(
        'Details',
        'Shipment SKU $Goods $Allocated_cost $Total $Unit_cost',
        group(rows, (r) => r[0]).flatMap(([id, g]) => {
          const [, , , , fee, duty] = g[0]
          const total = sum(g, (r) => r[3])
          check(total > 0 && g.every((r) => r[4] === fee && r[5] === duty))
          let rolling = 0,
            spent = 0
          return g.map(([, sku, qty, cost]) => {
            rolling += cost
            const cumulative = round((rolling / total) * (fee + duty)),
              share = cumulative - spent
            spent = cumulative
            return [id, sku, cost, share, cost + share, (cost + share) / qty]
          })
        }),
      ),
    ]
  },
)
