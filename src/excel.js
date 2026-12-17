import { utils, read, write, SSF } from '@e965/xlsx'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { table, check } from './data.js'

export function openWorkbook(bytes, { headers = 1, skip = 0, isoDates = false } = {}) {
  const count = Number(headers)
  check(
    headers !== '' && Number.isInteger(count) && count >= 0 && count <= 100,
    'Check header count',
  )
  check(Number.isInteger(Number(skip)) && Number(skip) >= 0, 'Check rows')
  const binary = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((v, i) => bytes[i] === v)
  let size = 0
  if (!binary)
    unzipSync(bytes, {
      filter(entry) {
        size += entry.originalSize
        check(size <= 80000000, 'Workbook expands beyond 80 MB.')
        return false
      },
    })
  const book = read(bytes, {
    type: 'array',
    dense: true,
    cellDates: !isoDates,
    cellNF: isoDates,
    cellHTML: false,
    sheetRows: 50002,
  })
  return book.SheetNames.map((name) => {
    try {
      const sheet = book.Sheets[name]
      check(sheet['!ref'], 'Empty sheet.')
      const { s, e } = utils.decode_range(sheet['!fullref'] || sheet['!ref'])
      check(
        e.r <= 50000 && e.c < 100 && (e.r - s.r) * (e.c - s.c + 1) <= 500000,
        'Use up to 50,000 rows, 100 columns and 500,000 cells per sheet.',
      )
      const matrix = []
      for (let i = s.r; i <= e.r; i++) {
        const row = []
        for (let j = s.c; j <= e.c; j++) {
          const c = sheet['!data']?.[i]?.[j]
          check(!c?.f || c.v != null, 'Save formulas as values before importing.')
          // Financial reports need the calendar date regardless of display format or timezone.
          if (isoDates && c?.t === 'n' && c.z && SSF.is_date(c.z)) {
            const date = SSF.parse_date_code(c.v, { date1904: book.Workbook?.WBProps?.date1904 })
            row.push(date ? [date.y, date.m, date.d].map(n => String(n).padStart(2,'0')).join('-') : utils.format_cell(c))
          } else if (c?.t === 'd') row.push(utils.format_cell(c))
          else row.push(c?.w ?? String(c?.v ?? ''))
        }
        if (row.some((x) => x !== '')) matrix.push(row)
      }
      const data = matrix.slice(Number(skip))
      check(data.length > count, 'Check header count')
      if (!count)
        return {
          sheet: name,
          header: false,
          ...table([data[0].map((_, j) => 'Column ' + (j + 1)), ...data]),
        }
      return {
        sheet: name,
        ...table(data.slice(count - 1)),
        ...(count > 1 ? { prefix: data.slice(0, count - 1) } : {}),
      }
    } catch (err) {
      return { sheet: name, error: err.message }
    }
  })
}
function makeSheet(t) {
  const sheet = utils.aoa_to_sheet([t.head, ...t.rows])
  sheet['!cols'] = t.head.map((h, i) => ({
    wch: Math.min(60, Math.max(12, h.length, ...t.rows.slice(0, 100).map((r) => r[i].length)) + 2),
  }))
  sheet['!autofilter'] = { ref: sheet['!ref'] }
  return sheet
}
export function combinedWorkbook(groups) {
  const book = utils.book_new()
  for (const group of groups) {
    // Numbered names remain unique when Excel truncates long keys.
    const name = group.name
      .replace(/[\[\]']/g, '_')
      .slice(0, 31)
      .replace(/[\ud800-\udbff]$/, '_')
    utils.book_append_sheet(book, makeSheet(group), name)
  }
  return new Uint8Array(write(book, { bookType: 'xlsx', type: 'array', compression: true }))
}
export function workbook(t) {
  const book = utils.book_new()
  utils.book_append_sheet(book, makeSheet(t), 'Data')
  const bytes = new Uint8Array(write(book, { bookType: 'xlsx', type: 'array', compression: true }))
  return t.counts && t.rows.length ? highlightDifferences(bytes, t.rows.length) : bytes
}

// Add Excel conditional formatting to our own single-sheet export.
// Rules follow the status column when the user sorts or filters rows.
function highlightDifferences(bytes, count) {
  const archive = unzipSync(bytes)
  const stylePath = 'xl/styles.xml',
    sheetPath = 'xl/worksheets/sheet1.xml'
  const statuses = ['Added', 'Removed', 'Changed']
  const fills = ['FFD9F5E6', 'FFFFE0E3', 'FFFFF1BD'].map(
    (color) => '<dxf><fill><patternFill><bgColor rgb="' + color + '"/></patternFill></fill></dxf>',
  )
  const rules = statuses.map(
    (status, i) =>
      '<cfRule type="expression" dxfId="' +
      i +
      '" priority="' +
      (i + 1) +
      '"><formula>$A2="' +
      status +
      '"</formula></cfRule>',
  )
  const formats =
    '<conditionalFormatting sqref="A2:E' +
    (count + 1) +
    '">' +
    rules.join('') +
    '</conditionalFormatting>'
  archive[stylePath] = strToU8(
    strFromU8(archive[stylePath]).replace(
      '<dxfs count="0"/>',
      '<dxfs count="3">' + fills.join('') + '</dxfs>',
    ),
  )
  archive[sheetPath] = strToU8(
    strFromU8(archive[sheetPath]).replace('<ignoredErrors>', formats + '<ignoredErrors>'),
  )
  return zipSync(archive, { level: 1 })
}
