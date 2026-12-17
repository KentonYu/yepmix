import { define, table, percent, group, sum } from '../batch.ts'

export default define(
  'Customer SKU +Quantity $List_price $Discount $Rebate $Freight',
  [
    ['K1', 'A', 10, 20, 25, 5, 10],
    ['K2', 'B', 2, 80, 20, 0, 10],
  ],
  (rows) => {
    const data = rows.map(([c, k, n, p, d, r, s]) => ({
      c,
      k,
      n,
      list: n * p,
      bill: n * p - d,
      net: n * p - d - r - s,
    }))
    return [
      table(
        'Details',
        'Customer SKU $List_value $Invoiced $Net_sales $Unit_price Leakage_%',
        data.map((r) => [
          r.c,
          r.k,
          r.list,
          r.bill,
          r.net,
          r.net / r.n,
          percent(r.list - r.net, r.list),
        ]),
      ),
      table(
        'Summary',
        'Customer $List_value $Net_sales $Difference',
        group(data, (r) => r.c).map(([c, g]) => [
          c,
          sum(g, (r) => r.list),
          sum(g, (r) => r.net),
          sum(g, (r) => r.list - r.net),
        ]),
      ),
    ]
  },
)
