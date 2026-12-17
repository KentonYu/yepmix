import { define, table, iso, group, sum, check, distinct } from '../batch.ts'

export default define(
  'Supplier Invoice @Due_date $Balance_due @As_of',
  [
    ['Elm', 'INV1', '2026-04-01', 50, '2026-04-03'],
    ['Elm', 'INV2', '2026-04-07', 90, '2026-04-03'],
    ['Elm', 'INV3', '2026-05-05', 40, '2026-04-03'],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    check(rows.every((r) => r[4] === rows[0][4]))
    return [
      table(
        'Summary',
        'Supplier $Past_due $0–7 $8–30 $31+ $Total',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const amounts = [0, 0, 0, 0]
          for (const [, , date, n, today] of g) {
            const d = date - today
            amounts[d < 0 ? 0 : d <= 7 ? 1 : d <= 30 ? 2 : 3] += n
          }
          return [k, ...amounts, sum(g, (r) => r[3])]
        }),
      ),
      table(
        'Details',
        'Due_date Supplier Invoice $Balance_due Days_overdue',
        rows
          .slice()
          .sort((a, b) => a[2] - b[2])
          .map(([s, i, d, n, t]) => [iso(d), s, i, n, Math.max(t - d, 0)]),
      ),
    ]
  },
)
