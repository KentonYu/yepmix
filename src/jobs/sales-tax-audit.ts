import { define, table, group, sum, round } from '../batch.ts'

export default define(
  'Reference Zone ~Taxable %Tax_rate ~Collected',
  [
    ['A', 'CA', 100, 8.5, 8],
    ['B', 'CA', 50, 8.5, 4.25],
  ],
  (rows) => {
    const data = rows.map(([ref, z, b, rate, c]) => ({
      ref,
      z,
      b,
      expected: round((b * round(rate * 100)) / 10000),
      c,
    }))
    return [
      table(
        'Summary',
        'Zone $Taxable $Calculated_tax $Collected $Difference',
        group(data, (r) => r.z).map(([z, g]) => {
          const e = sum(g, (r) => r.expected),
            c = sum(g, (r) => r.c)
          return [z, sum(g, (r) => r.b), e, c, c - e]
        }),
      ),
      table(
        'Exceptions',
        'Reference Zone $Calculated_tax $Collected $Difference',
        data
          .filter((r) => r.c !== r.expected)
          .map((r) => [r.ref, r.z, r.expected, r.c, r.c - r.expected]),
      ),
    ]
  },
)
