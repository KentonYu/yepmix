import { define, table, group, sum, check } from '../batch.ts'

export default define(
  'Group Category ~Amount',
  [
    ['East', 'A', 100],
    ['East', 'B', 200],
    ['West', 'B', 75],
    ['East', 'A', 10],
  ],
  (rows) => {
    const cols = [...new Set(rows.map((r) => r[1]))].sort()
    const groups = group(rows, (r) => r[0])
    check(
      cols.length <= 98 &&
        groups.length * (cols.length + 2) <= 500000 &&
        cols.every((x) => x.length <= 128),
      'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
    )
    const output = table(
      'Summary',
      'Group ' + cols.map((_, i) => '$C' + i).join(' ') + ' $Total',
      groups.map(([k, g]) => {
        const sums = new Map<string, number>()
        for (const [, c, v] of g) sums.set(c, (sums.get(c) ?? 0) + v)
        return [k, ...cols.map((c) => sums.get(c) ?? 0), sum(g, (r) => r[2])]
      }),
    )
    output.rawColumns = cols.map((v, i) => {
      output.head[i + 1] = '· ' + v
      return i + 1
    })
    return [
      output,
      table(
        'Details',
        'Category $Total',
        group(rows, (r) => r[1]).map(([k, g]) => [k, sum(g, (r) => r[2])]),
      ),
    ]
  },
)
