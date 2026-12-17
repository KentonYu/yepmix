import { define, table, sum, check, distinct } from '../batch.ts'

export default define(
  'SKU #On_hand $Unit_cost @Last_sale @As_of #Days',
  [
    ['A', 15, 6, '2026-01-01', '2026-04-01', 60],
    ['B', 5, 8, '2026-03-23', '2026-04-01', 30],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const lines = rows
      .map(([sku, n, c, last, end, limit]) => {
        check(end >= last)
        return { sku, n, age: end - last, late: end - last - limit, value: n * c }
      })
      .sort((a, b) => b.value - a.value)
    return [
      table(
        'Details',
        'SKU Days On_hand $Value Days_overdue',
        lines.filter((r) => r.n && r.late >= 0).map((r) => [r.sku, r.age, r.n, r.value, r.late]),
      ),
      table('Summary', 'SKUs $Value $At_risk', [
        [lines.length, sum(lines, (r) => r.value), sum(lines, (r) => (r.late >= 0 ? r.value : 0))],
      ]),
    ]
  },
)
