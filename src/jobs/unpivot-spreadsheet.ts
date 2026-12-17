import { define, table, check } from '../batch.ts'
import type { Job } from '../batch.ts'

const job: Job = {
  ...define(
    'ID Q1 Q2',
    [
      ['A', '11', '15'],
      ['B', '10', '20'],
    ],
    () => [],
  ),
  wholeSheet(head, rows) {
    // whole
    check(
      (head.length - 1) * rows.length <= 50000,
      'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
    )
    return [
      table(
        'Details',
        'ID Field Value',
        rows.flatMap((row) => row.slice(1).map((v, j) => [row[0], head[j + 1], v])),
      ),
    ]
  },
}
export default job
