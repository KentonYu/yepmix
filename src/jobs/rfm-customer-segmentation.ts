import { define, table, group, sum, distinct } from '../batch.ts'

export default define(
  'Customer Order @Date $Sales',
  [
    ['A', '01', '2026-01-01', 50],
    ['A', '02', '2026-01-04', 80],
    ['B', '03', '2026-01-03', 20],
  ],
  (rows) => {
    distinct(rows, (r) => r[1])
    const end = Math.max(...rows.map((r) => r[2]))
    const stats = group(rows, (r) => r[0]).map(([id, list]) => ({
      id,
      r: Math.max(...list.map((r) => r[2])),
      f: list.length,
      m: sum(list, (r) => r[3]),
    }))
    const scores = (values: number[]) => {
      const sorted = [...new Set(values)].sort((a, b) => a - b)
      return new Map(
        sorted.map((v, i) => [
          v,
          sorted.length === 1 ? 3 : 1 + Math.floor((i * 4) / (sorted.length - 1)),
        ]),
      )
    }
    const r = scores(stats.map((x) => x.r)),
      f = scores(stats.map((x) => x.f)),
      m = scores(stats.map((x) => x.m))
    return [
      table(
        'Details',
        'Customer Days Orders $Sales RFM',
        stats
          .map((x) => [x.id, end - x.r, x.f, x.m, [r.get(x.r), f.get(x.f), m.get(x.m)].join('')])
          .sort((a, b) => Number(b[4]) - Number(a[4])),
      ),
    ]
  },
)
