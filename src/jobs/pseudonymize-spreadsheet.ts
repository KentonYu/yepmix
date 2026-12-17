import { define, table, check } from '../batch.ts'
import type { Job } from '../batch.ts'

const job: Job = {
  ...define(
    'ID Q1 Q2',
    [
      ['A01', '78', '12'],
      ['A02', '20', '5'],
      ['A01', '17', '4'],
    ],
    () => [],
  ),
  wholeSheet(head, rows) {
    // whole
    check(
      head.length * rows.length <= 500000,
      'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
    )
    const aliases = new Map<string, string>()
    // Avoid ever emitting an original identifier as a generated alias.
    const reserved = new Set(rows.map((r) => r[0].trim()))
    let serial = 0
    const data = rows.map(([key, ...rest]) => {
      if (!aliases.has(key)) {
        let alias: string
        do {
          alias = 'ID-' + String(++serial).padStart(6, '0')
        } while (reserved.has(alias))
        aliases.set(key, alias)
      }
      return [aliases.get(key)!, ...rest]
    })
    return [{ name: 'Details', head, rawColumns: head.map((_, i) => i), rows: data, money: [] }]
  },
}
export default job
