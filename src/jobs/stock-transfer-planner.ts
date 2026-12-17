import { define, table, group, distinct } from '../batch.ts'

export default define(
  'SKU Warehouse #On_hand #Target_stock',
  [
    ['A', 'East', 25, 10],
    ['A', 'West', 1, 10],
    ['A', 'North', 3, 10],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    const moves: (string | number)[][] = [],
      balances: (string | number)[][] = []
    for (const [sku, g] of group(rows, (r) => r[0])) {
      const loc = g.map(([, w, s, t]) => ({ w, q: s - t }))
      const donors = loc.filter((r) => r.q > 0).sort((a, b) => b.q - a.q)
      let i = 0
      for (const to of loc.filter((r) => r.q < 0).sort((a, b) => a.q - b.q)) {
        while (i < donors.length && to.q < 0) {
          const from = donors[i],
            n = Math.min(from.q, -to.q)
          moves.push([sku, from.w, to.w, n])
          from.q -= n
          to.q += n
          if (!from.q) i++
        }
      }
      for (const r of loc) balances.push([sku, r.w, r.q])
    }
    return [
      table('Details', 'SKU From To Quantity', moves),
      table('Summary', 'SKU Warehouse Difference', balances),
    ]
  },
)
