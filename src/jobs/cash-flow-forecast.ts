import { define, table, iso, group, sum, check } from '../batch.ts'

export default define(
  '@Date $Inflow $Outflow ~Opening_balance',
  [
    ['2026-01-01', 500, 200, 100],
    ['2026-01-02', 0, 650, 100],
    ['2026-01-03', 400, 0, 100],
  ],
  (rows) => {
    let balance = rows[0][3]
    check(rows.every((r) => r[3] === balance))
    const daily = group(rows, (r) => r[0])
      .sort(([a], [b]) => a - b)
      .map(([d, g]) => {
        const start = balance,
          income = sum(g, (r) => r[1]),
          out = sum(g, (r) => r[2])
        balance += income - out
        return [iso(d), start, income, out, balance, Math.max(-balance, 0)]
      })
    return [
      table('Details', 'Date $Opening_balance $Inflow $Outflow $Balance $Gap', daily),
      table(
        'Exceptions',
        'Date $Balance $Gap',
        daily.filter((r) => Number(r[5]) > 0).map((r) => [r[0], r[4], r[5]]),
      ),
    ]
  },
)
