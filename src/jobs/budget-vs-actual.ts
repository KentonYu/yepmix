import { define, table, percent, group, sum, distinct } from '../batch.ts'

export default define(
  'Department Category $Budget ~Spent',
  [
    ['IT', 'Cloud', 100, 120],
    ['IT', 'Hardware', 200, 150],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    return [
      table(
        'Summary',
        'Department $Budget $Spent $Remaining_budget Usage_%',
        group(rows, (r) => r[0]).map(([k, g]) => {
          const budget = sum(g, (r) => r[2]),
            paid = sum(g, (r) => r[3])
          return [k, budget, paid, budget - paid, percent(paid, budget)]
        }),
      ),
      table(
        'Details',
        'Department Category $Budget $Spent $Remaining_budget',
        rows
          .map(([dept, cat, b, s]) => [dept, cat, b, s, b - s])
          .sort((a, b) => Number(a[4]) - Number(b[4])),
      ),
    ]
  },
)
