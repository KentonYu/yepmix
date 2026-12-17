import { define, table, iso, group, sum, check, round, distinct } from '../batch.ts'

export default define(
  'Contract @Start_date @End_date $Amount',
  [
    ['A', '2026-01-30', '2026-02-02', 100],
    ['B', '2026-02-01', '2026-02-28', 750],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const out: { id: string; m: string; n: number; part: number; left: number }[] = []
    for (const [id, start, end, amount] of rows) {
      check(end >= start && end - start <= 3660 && start >= -25567)
      let used = 0
      for (let from = start; from <= end;) {
        const m = iso(from).slice(0, 7)
        const to = Math.min(end + 1, Date.UTC(+m.slice(0, 4), +m.slice(5), 1) / 86400000)
        const total = round(((to - start) * amount) / (end - start + 1))
        out.push({ id, m, n: to - from, part: total - used, left: amount - total })
        check(
          out.length <= 50000,
          'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
        )
        used = total
        from = to
      }
    }
    return [
      table(
        'Details',
        'Contract Month Days $Amount $Balance',
        out.map((r) => [r.id, r.m, r.n, r.part, r.left]),
      ),
      table(
        'Summary',
        'Month $Amount',
        group(out, (r) => r.m)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, g]) => [k, sum(g, (r) => r.part)]),
      ),
    ]
  },
)
