import { define, table, iso, group, sum, check, round } from '../batch.ts'

export default define(
  'Employee Project @Date #Minutes #Break_minutes $Hourly_rate',
  [
    ['Ada', 'East', '2026-03-01', 510, 30, 25],
    ['Ada', 'West', '2026-03-02', 240, 0, 25],
    ['Bo', 'West', '2026-03-02', 120, 0, 30],
  ],
  (rows) => {
    const lines = rows.map(([name, p, d, n, b, c]) => {
      check(b <= n && n <= 1440)
      return { name, p, d, mins: n - b, amount: round(((n - b) * c) / 60) }
    })
    return [
      table(
        'Summary',
        'Employee Minutes $Cost',
        group(lines, (r) => r.name).map(([k, g]) => [
          k,
          sum(g, (r) => r.mins),
          sum(g, (r) => r.amount),
        ]),
      ),
      table(
        'Details',
        'Project Minutes $Cost',
        group(lines, (r) => r.p).map(([k, g]) => [
          k,
          sum(g, (r) => r.mins),
          sum(g, (r) => r.amount),
        ]),
      ),
      table(
        'Date',
        'Date Employee Project Minutes $Cost',
        lines.map((r) => [iso(r.d), r.name, r.p, r.mins, r.amount]),
      ),
    ]
  },
)
