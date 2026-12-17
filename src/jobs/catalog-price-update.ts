import { define, table, round, distinct } from '../batch.ts'

export default define(
  'SKU Category $Price %Increase %Discount_rate $Floor',
  [
    ['A', 'Shoes', 100, 10, 20, 90],
    ['B', 'Shoes', 100, 20, 5, 70],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const prices = rows.map(([sku, k, p, up, off, floor]) => {
      const calc = round(p * (1 + up / 100) * (1 - off / 100))
      return { sku, k, p, calc, next: Math.max(calc, floor) }
    })
    return [
      table(
        'Details',
        'SKU Category $Price $Calculated $New_price $Difference',
        prices.map((r) => [r.sku, r.k, r.p, r.calc, r.next, r.next - r.p]),
      ),
      table(
        'Summary',
        'SKU $New_price',
        prices.map((r) => [r.sku, r.next]),
      ),
    ]
  },
)
