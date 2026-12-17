import { define, table, iso, percent, group } from '../batch.ts'

export default define(
  'Customer @Date',
  [
    ['A', '2026-01-02'],
    ['A', '2026-02-02'],
    ['B', '2026-01-09'],
    ['C', '2026-02-02'],
  ],
  (rows) => {
    const cohorts = new Map<string, Map<string, number>>()
    for (const [, list] of group(rows, (r) => r[0])) {
      const months = [...new Set(list.map((r) => iso(r[1]).slice(0, 7)))].sort(),
        first = months[0]
      const counts = cohorts.get(first) ?? new Map<string, number>()
      for (const m of months) counts.set(m, (counts.get(m) ?? 0) + 1)
      cohorts.set(first, counts)
    }
    const index = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5))
    const end = Math.max(...rows.map((r) => index(iso(r[1]).slice(0, 7))))
    return [
      table(
        'Details',
        'Cohort Month Customers Active Retention_%',
        [...cohorts]
          .sort(([a], [b]) => a.localeCompare(b))
          .flatMap(([start, counts]) => {
            const size = counts.get(start)!
            return Array.from({ length: Math.min(25, end - index(start) + 1) }, (_, n) => {
              const key = new Date(Date.UTC(+start.slice(0, 4), +start.slice(5) - 1 + n, 1))
                .toISOString()
                .slice(0, 7)
              const active = counts.get(key) ?? 0
              return [start, n, size, active, percent(active, size)]
            })
          }),
      ),
    ]
  },
)
