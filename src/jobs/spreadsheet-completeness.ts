import { define, table, percent, check } from '../batch.ts'
import type { Job } from '../batch.ts'

const job: Job = {
  ...define(
    'ID Q1 Q2',
    [
      ['A', '100', ''],
      ['B', '', '9'],
      ['C', '42', '2'],
    ],
    () => [],
  ),
  wholeSheet(head, rows) {
    // whole
    const missing: (string | number)[][] = []
    const stats = head.slice(1).map((h, i) => {
      const values = new Set<string>()
      let blanks = 0
      for (const [j, row] of rows.entries()) {
        const value = row[i + 1].trim()
        if (value) values.add(value)
        else {
          blanks++
          check(
            missing.length < 50000,
            'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
          )
          missing.push([row[0], j + 1, h])
        }
      }
      return [h, rows.length, blanks, values.size, percent(rows.length - blanks, rows.length)]
    })
    return [
      table('Summary', 'Field Rows Missing Unique Completeness_%', stats),
      table('Exceptions', 'ID Record Field', missing),
    ]
  },
}
export default job
