import { define, table, distinct } from '../batch.ts'

export default define(
  'Order SKU +Ordered #Received #Billed $Unit_price $Billed_price',
  [
    ['101', 'B', 10, 8, 10, 5, 6],
    ['102', 'C', 5, 5, 5, 2, 2],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    const lines = rows.map(([id, k, qty, received, billed, p, actual]) => [
      id,
      k,
      received - qty,
      billed - received,
      actual - p,
      actual * billed - Math.min(received, qty) * p,
    ])
    return [
      table(
        'Exceptions',
        'Order SKU Received_gap Billed_gap $Price_gap $Difference',
        lines.filter((r) => r.slice(2).some(Number)),
      ),
      table('Details', 'Order SKU Received_gap Billed_gap $Price_gap $Difference', lines),
    ]
  },
)
