import { define, table, group, check, distinct } from '../batch.ts'

export default define(
  'SKU Supplier +Demand $Unit_price #Minimum_order +Case_size $Shipping_cost',
  [
    ['A', 'East', 10, 4, 0, 6, 4],
    ['A', 'West', 10, 4.5, 0, 1, 3],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    const quotes = group(rows, (r) => r[0]).map(([sku, g]) => {
      check(g.every((r) => r[2] === g[0][2]))
      return g
        .map(([, supplier, n, price, min, pack, fee]) => {
          const qty = Math.ceil(Math.max(n, min) / pack) * pack
          return { sku, supplier, qty, total: qty * price + fee }
        })
        .sort((a, b) => a.total - b.total)
    })
    return [
      table(
        'Details',
        'SKU Supplier Quantity $Total $Difference',
        quotes.flatMap((list) =>
          list.map((r) => [r.sku, r.supplier, r.qty, r.total, r.total - list[0].total]),
        ),
      ),
      table(
        'Summary',
        'SKU Supplier $Total',
        quotes.flatMap((list) =>
          list.filter((r) => r.total === list[0].total).map((r) => [r.sku, r.supplier, r.total]),
        ),
      ),
    ]
  },
)
