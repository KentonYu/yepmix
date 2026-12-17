import { define, table, group, sum, check } from '../batch.ts'

export default define(
  'Reference Account $Debit $Credit',
  [
    ['J1', 'Cash', 100, 0],
    ['J1', 'Sales', 0, 90],
    ['J2', 'Cash', 50, 0],
    ['J2', 'Loan', 0, 50],
  ],
  (rows) => {
    check(rows.every((r) => r[2] > 0 !== r[3] > 0))
    const entries = group(rows, (r) => r[0]).map(([id, g]) => {
      const debit = sum(g, (r) => r[2]),
        credit = sum(g, (r) => r[3])
      return [id, debit, credit, debit - credit]
    })
    return [
      table(
        'Exceptions',
        'Reference $Debit $Credit $Difference',
        entries.filter((r) => r[3] !== 0),
      ),
      table('Summary', 'Reference $Debit $Credit $Difference', entries),
      table(
        'Details',
        'Account $Debit $Credit $Balance',
        group(rows, (r) => r[1]).map(([k, g]) => [
          k,
          sum(g, (r) => r[2]),
          sum(g, (r) => r[3]),
          sum(g, (r) => r[2] - r[3]),
        ]),
      ),
    ]
  },
)
