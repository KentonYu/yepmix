import { define, table, iso, group, check, distinct } from '../batch.ts'

export default define(
  'SKU Lot @Expiry #On_hand #Demand @As_of',
  [
    ['A', 'L1', '2026-08-01', 4, 6, '2026-01-01'],
    ['A', 'L2', '2026-09-11', 8, 6, '2026-01-01'],
    ['B', 'L3', '2025-01-01', 6, 2, '2026-01-01'],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    const out: (string | number)[][] = [],
      totals: (string | number)[][] = []
    for (const [sku, g] of group(rows, (r) => r[0])) {
      let left = g[0][4],
        expired = 0
      check(g.every((r) => r[4] === g[0][4] && r[5] === g[0][5]))
      for (const [, lot, date, n, , asof] of g.sort((a, b) => a[2] - b[2])) {
        const take = date > asof ? Math.min(n, left) : 0
        if (date <= asof) expired += n
        out.push([sku, lot, iso(date), n, take, n - take])
        left -= take
      }
      totals.push([sku, g[0][4], left, expired])
    }
    return [
      table('Details', 'SKU Lot Expiry On_hand Allocated Remaining', out),
      table('Summary', 'SKU Demand Shortage Expired', totals),
    ]
  },
)
