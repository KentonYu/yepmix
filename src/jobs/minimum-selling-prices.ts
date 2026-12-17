import { define, table, check, round, distinct } from '../batch.ts'

export default define(
  'SKU $Unit_cost $Fixed_fee %Rate_% %Target_margin $Price',
  [
    ['A', 65, 5, 10, 20, 92],
    ['B', 10, 1, 5, 25, 17],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const result = rows.map(([k, c, f, fee, margin, p]) => {
      const keep = 10000 - round(100 * fee) - round(100 * margin)
      check(keep > 0)
      const target = Math.ceil(((c + f) * 10000) / keep)
      return [
        k,
        p,
        target,
        Math.max(0, target - p),
        p ? round(((p - c - f) * 10000) / p - round(fee * 100)) / 100 : '',
      ]
    })
    return [
      table('Details', 'SKU $Price $Floor $Gap Margin_%', result),
      table(
        'Exceptions',
        'SKU $Price $Floor $Gap Margin_%',
        result.filter((r) => Number(r[3]) > 0),
      ),
    ]
  },
)
