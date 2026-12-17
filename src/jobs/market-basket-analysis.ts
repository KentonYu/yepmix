import { define, table, percent, group, check, round } from '../batch.ts'

export default define(
  'Order SKU',
  [
    ['01', 'A'],
    ['01', 'B'],
    ['02', 'A'],
    ['01', 'B'],
    ['03', 'C'],
  ],
  (rows) => {
    const baskets = group(rows, (r) => r[0]),
      counts = new Map<string, number>(),
      combos = new Map<string, [string, string, number]>()
    for (const [, items] of baskets) {
      const skus = [...new Set(items.map((r) => r[1]))].sort()
      check(skus.length <= 60, 'Use at most 60 distinct SKUs per order.')
      for (const [i, a] of skus.entries()) {
        counts.set(a, (counts.get(a) ?? 0) + 1)
        for (const b of skus.slice(i + 1)) {
          const key = JSON.stringify([a, b]),
            pair = combos.get(key)
          if (pair) pair[2]++
          else combos.set(key, [a, b, 1])
          check(
            combos.size <= 50000,
            'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
          )
        }
      }
    }
    const total = baskets.length
    return [
      table(
        'Details',
        'SKU_A SKU_B Orders Support_% A_→_B_% B_→_A_% Lift',
        [...combos.values()]
          .sort((a, b) => b[2] - a[2])
          .map(([a, b, n]) => {
            const x = counts.get(a)!,
              y = counts.get(b)!
            return [
              a,
              b,
              n,
              percent(n, total),
              percent(n, x),
              percent(n, y),
              round((100 * n * total) / (x * y)) / 100,
            ]
          }),
      ),
      table(
        'Summary',
        'SKU Orders Share_%',
        [...counts].map(([sku, n]) => [sku, n, percent(n, total)]),
      ),
    ]
  },
)
