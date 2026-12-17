import { define, table, check, distinct } from '../batch.ts'

export default define(
  'Asset $Cost $Residual +Months #Elapsed',
  [
    ['A', 1000, 100, 36, 10],
    ['B', 400, 0, 24, 24],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    return [
      table(
        'Details',
        'Asset $Cost $Accumulated $Book_value $Next_month Remaining_months',
        rows.map(([k, c, res, m, n]) => {
          check(res <= c)
          const dep = (i: number) =>
            Number((BigInt(c - res) * BigInt(Math.min(i, m)) + BigInt(m) / 2n) / BigInt(m))
          return [k, c, dep(n), c - dep(n), dep(n + 1) - dep(n), Math.max(m - n, 0)]
        }),
      ),
    ]
  },
)
