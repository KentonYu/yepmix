import { define, table, percent, group, sum, check } from '../batch.ts'

export default define(
  'SKU #Units_sold #Returned $Refunds',
  [
    ['A', 10, 2, 50],
    ['B', 30, 0, 0],
    ['A', 15, 1, 25],
  ],
  (rows) => {
    const result = group(rows, (r) => r[0]).map(([sku, list]) => {
      const sold = sum(list, (r) => r[1]),
        back = sum(list, (r) => r[2]),
        cost = sum(list, (r) => r[3])
      check(back <= sold)
      return [sku, sold, back, percent(back, sold), cost, back ? cost / back : '']
    })
    return [
      table(
        'Details',
        'SKU Units_sold Returned Return_% $Refunds $Per_return',
        result.sort((a, b) => Number(b[3]) - Number(a[3])),
      ),
    ]
  },
)
