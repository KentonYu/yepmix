import { define, table, iso, percent, group, sum, distinct } from '../batch.ts'

export default define(
  'Order Carrier @Promised @Delivered',
  [
    ['A', 'East', '2026-03-01', '2026-03-03'],
    ['B', 'East', '2026-03-02', '2026-03-01'],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    return [
      table(
        'Summary',
        'Carrier Orders Late On_time_% Days',
        group(rows, (r) => r[1]).map(([k, g]) => {
          const late = g.filter((r) => r[3] > r[2])
          return [
            k,
            g.length,
            late.length,
            percent(g.length - late.length, g.length),
            sum(late, (r) => r[3] - r[2]),
          ]
        }),
      ),
      table(
        'Details',
        'Order Carrier Promised Delivered Days',
        rows.filter((r) => r[3] > r[2]).map(([id, c, a, b]) => [id, c, iso(a), iso(b), b - a]),
      ),
    ]
  },
)
