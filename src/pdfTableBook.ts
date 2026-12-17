import { utils, write } from '@e965/xlsx'
import type { sheets } from './pdfTables.ts'

export function tableBook(groups: ReturnType<typeof sheets>) {
  const book = utils.book_new()
  for (const { name, head, rows } of groups) {
    // Explicit strings keep identifiers and formula-like PDF text inert.
    const sheet = utils.aoa_to_sheet([head, ...rows])
    sheet['!cols'] = head.map((h, i) => ({
      wch: Math.min(
        55,
        Math.max(12, h.length, ...rows.slice(0, 150).map((r) => String(r[i]).length)) + 3,
      ),
    }))
    sheet['!autofilter'] = { ref: sheet['!ref']! }
    utils.book_append_sheet(book, sheet, name)
  }
  return new Uint8Array(write(book, { bookType: 'xlsx', type: 'array', compression: true }))
}
