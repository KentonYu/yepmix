import { define, table, group, sum, check, distinct } from '../batch.ts'

export default define(
  'Bundle Component #Orders +Per_bundle',
  [
    ['Kit', 'Cup', 4, 2],
    ['Set', 'Cup', 3, 1],
    ['Kit', 'Lid', 4, 2],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify([r[0], r[1]]))
    for (const [, g] of group(rows, (r) => r[0])) check(g.every((r) => r[2] === g[0][2]))
    const parts = rows.map(([bundle, part, count, unit]) => ({ bundle, part, qty: count * unit }))
    return [
      table(
        'Summary',
        'Component Quantity Bundles',
        group(parts, (r) => r.part).map(([p, g]) => [p, sum(g, (r) => r.qty), g.length]),
      ),
      table(
        'Details',
        'Bundle Component Quantity',
        parts.map((r) => [r.bundle, r.part, r.qty]),
      ),
    ]
  },
)
