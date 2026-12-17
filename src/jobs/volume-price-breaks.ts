import { define, table, group, check, distinct } from '../batch.ts'

export default define(
  'SKU +Demand +Threshold $Unit_price',
  [
    ['A', 90, 1, 10],
    ['A', 90, 100, 8],
    ['B', 1, 1, 3],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify([r[0], r[2]]))
    const out: (string | number)[][] = []
    for (const [sku, g] of group(rows, (r) => r[0])) {
      const demand = g[0][1]
      check(g.every((r) => r[1] === demand))
      const tiers = g.sort((a, b) => a[2] - b[2])
      check(tiers[0][2] <= demand)
      const price = (n: number) => tiers.filter((t) => t[2] <= n).at(-1)![3]
      const current = price(demand),
        base = demand * current
      const choices = tiers
        .map(([, , threshold, p]) => ({ n: Math.max(threshold, demand), p }))
        .filter((r) => r.n > demand || r.p === current)
        .sort((a, b) => a.n * a.p - b.n * b.p || a.n - b.n)
      const { n, p } = choices[0]
      out.push([sku, demand, n, p, n * p, base - n * p])
    }
    return [table('Details', 'SKU Demand Quantity $Unit_price $Total $Savings', out)]
  },
)
