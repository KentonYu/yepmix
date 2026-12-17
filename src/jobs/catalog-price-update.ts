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
      // Multiply both rates in basis points, rounding once at the final cent.
      const scaled = BigInt(p) * BigInt(10000 + round(up * 100)) * BigInt(10000 - round(off * 100))
      const calc = Number((scaled + 50000000n) / 100000000n)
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
