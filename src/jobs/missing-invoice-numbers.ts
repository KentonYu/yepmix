import { define, table, group } from '../batch.ts'

export default define(
  'Series #Sequence',
  [
    ['A', 10],
    ['A', 12],
    ['A', 12],
    ['B', 4],
  ],
  (rows) => {
    const gaps: (string | number)[][] = [],
      repeats: (string | number)[][] = []
    for (const [series, g] of group(rows, (r) => r[0])) {
      const numbers = group(g, (r) => r[1]).sort(([a], [b]) => a - b)
      let previous = numbers[0][0] - 1
      for (const [n, list] of numbers) {
        if (n > previous + 1) gaps.push([series, previous + 1, n - 1, n - previous - 1])
        if (list.length > 1) repeats.push([series, n, list.length])
        previous = n
      }
    }
    return [
      table('Details', 'Series First_missing Last_missing Count', gaps),
      table('Exceptions', 'Series Sequence Count', repeats),
    ]
  },
)
