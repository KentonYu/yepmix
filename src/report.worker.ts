import { utils, write } from '@e965/xlsx'
import type { Table } from './financeReports'

self.onmessage = ({ data }: { data: Table[] }) => {
  try {
    const book = utils.book_new()
    for (const { name, head, rows, money } of data) {
      const ws = utils.aoa_to_sheet([head, ...rows])
      ws['!autofilter'] = { ref: ws['!ref']! }
      ws['!cols'] = head.map((h, i) => ({
        wch: Math.max(
          16,
          h.length + 3,
          ...rows.slice(0, 60).map((row) => Math.min(48, String(row[i]).length + 2)),
        ),
      }))
      for (const c of money)
        for (let r = 1; r <= rows.length; r++) ws[utils.encode_cell({ r, c })].z = '#,##0.00'
      utils.book_append_sheet(book, ws, name)
    }
    const bytes = write(book, { type: 'array', bookType: 'xlsx', compression: true }) as ArrayBuffer
    self.postMessage(bytes, { transfer: [bytes] })
  } catch {
    self.postMessage(null)
  }
}
