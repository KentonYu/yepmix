import { define, table, percent, group, sum, distinct } from '../batch.ts'

export default define(
  'Supplier Order +Ordered #Received @Promised @Delivered',
  [
    ['X', 'A', 50, 50, '2026-01-03', '2026-01-02'],
    ['X', 'B', 50, 40, '2026-01-02', '2026-01-03'],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    return [
      table(
        'Summary',
        'Supplier Orders OTIF OTIF_% Fill_%',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const pass = g.filter((r) => r[3] >= r[2] && r[5] <= r[4]).length
          return [
            k,
            g.length,
            pass,
            percent(pass, g.length),
            percent(
              sum(g, (r) => Math.min(r[2], r[3])),
              sum(g, (r) => r[2]),
            ),
          ]
        }),
      ),
      table(
        'Details',
        'Supplier Order Shortage Days',
        rows
          .filter((r) => r[2] > r[3] || r[5] > r[4])
          .map(([s, o, a, b, d, t]) => [s, o, Math.max(0, a - b), Math.max(0, t - d)]),
      ),
    ]
  },
)
