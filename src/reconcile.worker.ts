import { utils, write } from '@e965/xlsx'
import type { Report, Entry } from './reconcile'

self.onmessage = ({ data }: { data: { report: Report; labels: Record<string, string> } }) => {
  try {
    const { report, labels: t } = data
    const book = utils.book_new()
    function append(
      name: string,
      head: string[],
      rows: (string | number | null)[][],
      money: number[],
    ) {
      const ws = utils.aoa_to_sheet([head.map((k) => t[k]), ...rows])
      ws['!cols'] = head.map((h) => ({
        wch: Math.max(18, t[h].length + 4, h === 'Status' ? 30 : 0),
      }))
      ws['!autofilter'] = { ref: ws['!ref']! }
      for (const col of money)
        for (let row = 1; row <= rows.length; row++) {
          const cell = ws[utils.encode_cell({ r: row, c: col })]
          if (cell) cell.z = '#,##0.00'
        }
      utils.book_append_sheet(book, ws, t[name])
    }
    const head = [
      'Invoice number',
      'Currency',
      'Invoice amount',
      'Net received',
      'Balance due',
      'Payments',
      'Status',
    ]
    const line = (e: Entry) => [
      e.ref,
      e.currency,
      e.billed === null ? null : e.billed / 100,
      e.received / 100,
      e.balance === null ? null : e.balance / 100,
      e.count,
      t[e.status],
    ]
    append('Reconciliation', head, report.entries.map(line), [2, 3, 4])
    append(
      'Exceptions',
      head,
      report.entries.filter((e) => e.status !== 'Paid in full').map(line),
      [2, 3, 4],
    )
    append(
      'Payments',
      ['Record', 'Payment ID', 'Invoice number', 'Currency', 'Payment amount', 'Status'],
      report.payments.map((p) => [
        p.record,
        p.transaction,
        p.ref,
        p.currency,
        p.amount / 100,
        t[p.status],
      ]),
      [4],
    )
    const bytes = write(book, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer
    self.postMessage({ bytes }, { transfer: [bytes] })
  } catch {
    self.postMessage({ error: true })
  }
}
