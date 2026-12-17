import { define, table, iso, percent, check, round, distinct } from '../batch.ts'

export default define(
  'Invoice $Amount %Discount_rate @Discount_date @Due_date @As_of',
  [
    ['A', 1000, 2, '2026-01-10', '2026-01-30', '2026-01-05'],
    ['B', 400, 1, '2026-01-03', '2026-01-25', '2026-01-05'],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const data = rows.map(([id, v, rate, d, end, today]) => {
      check(d < end && rate < 100 && today === rows[0][5])
      const savings = d >= today ? round((v * round(rate * 100)) / 10000) : 0
      return [
        id,
        iso(d),
        savings,
        v - savings,
        savings && v > savings ? percent(savings * 365, (v - savings) * (end - d)) : '',
      ]
    })
    return [
      table(
        'Details',
        'Invoice Discount_date $Savings $Payment APR',
        data.sort((a, b) => Number(b[2]) - Number(a[2])),
      ),
    ]
  },
)
