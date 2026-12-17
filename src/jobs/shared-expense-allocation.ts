import { define, table, group, sum, check, distinct } from '../batch.ts'

export default define(
  'Reference Department $Amount #Weight',
  [
    ['Rent', 'A', 100, 1],
    ['Rent', 'B', 100, 1],
    ['Rent', 'C', 100, 1],
  ],
  (rows) => {
    distinct(rows, (r) => JSON.stringify(r.slice(0, 2)))
    const lines = group(rows, (r) => r[0]).flatMap(([id, g]) => {
      const amount = g[0][2],
        total = sum(g, (r) => r[3])
      check(total > 0 && g.every((r) => r[2] === amount))
      const parts = g.map(([, dept, , w]) => {
        const x = BigInt(amount) * BigInt(w)
        return { id, dept, w, part: Number(x / BigInt(total)), frac: Number(x % BigInt(total)) }
      })
      const rest = amount - sum(parts, (r) => r.part)
      for (const r of parts
        .slice()
        .sort((a, b) => b.frac - a.frac)
        .slice(0, rest))
        r.part++
      return parts
    })
    return [
      table(
        'Details',
        'Reference Department Weight $Amount',
        lines.map((r) => [r.id, r.dept, r.w, r.part]),
      ),
      table(
        'Summary',
        'Department $Amount',
        group(lines, (r) => r.dept).map(([k, g]) => [k, sum(g, (r) => r.part)]),
      ),
    ]
  },
)
