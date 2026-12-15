import { readSheet } from 'read-excel-file/universal-single-thread'
import { unzipSync } from 'fflate'
import { compare, merge, type DataTable, originals, exportsByMonth, asCsv } from './tables.ts'
import { parse } from './csv.ts'

async function excel(file: File): Promise<DataTable> {
  const bytes = await file.arrayBuffer()
  let total = 0
  // Inspect central directory metadata without unpacking the workbook twice.
  unzipSync(new Uint8Array(bytes), {
    filter: (entry) => {
      total += entry.originalSize
      if (total > 32 * 1024 ** 2)
        throw Error('Workbook expands beyond 32 MiB. Save a smaller copy.')
      return false
    },
  })
  const sheet = await readSheet(bytes, 1, { trim: false, parseNumber: (v) => v })
  const width = sheet[0]?.length
  if (!width || sheet.length < 2)
    throw Error('Include a header row and data in the first worksheet.')
  if (width > 100 || sheet.length > 50001 || (sheet.length - 1) * width > 500000)
    throw Error('Use at most 100 columns, 50,000 rows and 500,000 cells per sheet.')
  const [header, ...rows] = sheet.map((row) =>
    row.map((v) => (v instanceof Date ? v.toISOString() : String(v ?? ''))),
  )
  const names = header.map((v) => v.trim())
  if (names.includes('') || new Set(names).size !== width)
    throw Error('Use unique, non-empty column headers in the first worksheet.')
  return { header, rows: rows.filter((r) => r.some((v) => v !== '')) }
}
let books: DataTable[] = []
function result(table: DataTable, counts?: object) {
  const formula = [table.header, ...table.rows].some((row) =>
    row.some((v) => /^[\t\n\r]|^\s*[=+@-]/.test(v)),
  )
  self.postMessage({
    output: {
      ...table,
      rows: table.rows.slice(0, 10),
      total: table.rows.length,
      blob: asCsv(table),
      counts,
      formula,
    },
  })
}
self.onmessage = async ({ data }) => {
  try {
    if (data.key != null) {
      const report = compare(books[0], books[1], data.key)
      result(report, report.counts)
    } else if (data.excel) {
      books = data.demo ? originals : [await excel(data.files[0]), await excel(data.files[1])]
      const keys = books[0].header.filter((h) => books[1].header.includes(h))
      if (keys.length !== books[0].header.length || keys.length !== books[1].header.length)
        throw Error('Use the same column names in both worksheets.')
      self.postMessage({ keys })
    } else {
      const sheets: DataTable[] = []
      let n = 0
      if (!data.demo)
        for (const file of data.files) {
          const sheet = parse(new Uint8Array(await file.arrayBuffer()))
          n += sheet.rows.length * sheet.header.length
          if (n > 2000000) throw Error('The combined files exceed 2 million cells.')
          sheets.push(sheet)
        }
      result(merge(data.demo ? exportsByMonth : sheets))
    }
  } catch (e) {
    self.postMessage({
      error:
        e instanceof Error &&
        (e.name === 'CsvError' ||
          /^(The |Choose |Use |Include |Workbook |Column |Reduce )/.test(e.message))
          ? e.message
          : !data.excel && data.key == null
            ? 'Cannot read these CSVs. Check the files and try again.'
            : 'Cannot read this file. Use a valid, unencrypted .xlsx workbook with values in the first sheet.',
    })
  }
}
