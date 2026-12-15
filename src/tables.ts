import { line } from './archive.ts'
export interface DataTable {
  header: string[]
  rows: string[][]
}
function order(header: string[], other: string[]) {
  const indices = header.map((h) => other.indexOf(h))
  if (header.length !== other.length || indices.includes(-1))
    throw Error(
      'Column names differ. Use the same headers, including spaces and capitalization, in every file.',
    )
  return indices
}
export function merge(sheets: DataTable[]): DataTable {
  const header = sheets[0].header
  const rows: string[][] = []
  for (const sheet of sheets) {
    const indices = order(header, sheet.header)
    const total = rows.length + sheet.rows.length
    if (total > 100000 || total * header.length > 2000000)
      throw Error('Reduce the combined files to 100,000 rows and 2 million cells or fewer.')
    for (const row of sheet.rows) rows.push(indices.map((i) => row[i]))
  }
  return { header, rows }
}
function byID(sheet: DataTable, key: string, source: string) {
  const i = sheet.header.indexOf(key)
  if (i < 0) throw Error('Choose a key present in both sheets.')
  const map = new Map<string, string[]>()
  for (const row of sheet.rows) {
    const id = row[i]
    if (!id.trim() || map.has(id))
      throw Error(
        'The ' + source + ' sheet has a blank or repeated key. Choose a unique ID column.',
      )
    map.set(id, row)
  }
  return map
}
export function compare(before: DataTable, after: DataTable, key: string) {
  const indices = order(before.header, after.header)
  const a = byID(before, key, 'original'),
    b = byID(after, key, 'updated')
  const counts = { added: 0, removed: 0, changed: 0, unchanged: 0 }
  const rows: string[][] = []
  let chars = 0
  function add(entry: string[]) {
    chars += entry.reduce((n, c) => n + c.length, 0)
    if (rows.length >= 100000 || chars > 16000000)
      throw Error('The difference report is too large. Compare smaller worksheets.')
    rows.push(entry)
  }
  for (const [id, row] of a) {
    const next = b.get(id)
    if (!next) {
      counts.removed++
      add(['Removed', id, '', '', ''])
      continue
    }
    let changed = false
    indices.forEach((i, j) => {
      if (row[j] !== next[i]) {
        add(['Changed', id, before.header[j], row[j], next[i]])
        changed = true
      }
    })
    if (changed) counts.changed++
    else counts.unchanged++
  }
  for (const id of b.keys())
    if (!a.has(id)) {
      counts.added++
      add(['Added', id, '', '', ''])
    }
  return { header: ['Status', 'Key value', 'Column', 'Before', 'After'], rows, counts }
}
export function asCsv(table: DataTable) {
  return new Blob(['\uFEFF', line(table.header), table.rows.map(line).join('')], {
    type: 'text/csv;charset=utf-8',
  })
}
export const originals: DataTable[] = [
  {
    header: ['SKU', 'Product', 'Stock'],
    rows: [
      ['A01', 'Coffee', '12'],
      ['A02', 'Tea', '16'],
      ['A03', 'Milk', '8'],
    ],
  },
  {
    header: ['SKU', 'Product', 'Stock'],
    rows: [
      ['A02', 'Tea', '16'],
      ['A01', 'Coffee', '15'],
      ['A04', 'Juice', '9'],
    ],
  },
]
export const exportsByMonth: DataTable[] = [
  {
    header: ['Order ID', 'Store', 'Total'],
    rows: [
      ['00001', 'East', '24.00'],
      ['00002', 'West', '36.00'],
    ],
  },
  {
    header: ['Store', 'Total', 'Order ID'],
    rows: [
      ['East', '18.00', '00003'],
      ['West', '12.00', '00004'],
    ],
  },
]
