import Papa from 'papaparse'
import { csv, check } from './data.js'
import { visible } from './columnTypes.js'

export function rectangle([i, j], [r, c]) {
  return {
    top: Math.min(i, r),
    left: Math.min(j, c),
    bottom: Math.max(i, r),
    right: Math.max(j, c),
  }
}
export function rangeText(rows, cols, { top, left, bottom, right }) {
  const fields = cols.slice(left, right + 1)
  const [head, ...body] = rows.slice(top, bottom + 1).map((row) => fields.map(({ j }) => row[j]))
  const text = csv({ head, rows: body }, true, '\t').slice(1)
  // Preserve a final empty cell when a spreadsheet strips the last line break.
  return !text || text.endsWith('\r\n') ? text + '""' : text
}

export function pasteCells(text, data, cols, box) {
  check(typeof text === 'string' && text.length > 0, 'Enter a value')
  check(new Blob([text]).size <= 20 * 1024 ** 2, 'Output too large')
  const { top, left, bottom, right } = box
  const h = bottom - top + 1,
    w = right - left + 1
  const source = []
  let error = false
  const sizeError =
    'The pasted cells do not fit. Select the same size or a single starting cell on this page.'
  // Read only the current page. Never drop excess rows or columns.
  Papa.parse(text.replace(/\r\n$|[\r\n]$/, ''), {
    delimiter: '\t',
    step({ data: row, errors }, parser) {
      if (errors.length || !row.length || (source.length && source[0].length !== row.length)) {
        error = true
        parser.abort()
        return
      }
      check(source.length + top < data.rows.length && row.length + left <= cols.length, sizeError)
      source.push(row)
    },
  })
  check(!error && source.length, 'Check quotes and delimiters')
  let values = source
  if (source.length === 1 && source[0].length === 1) {
    check(source[0][0].length * h * w <= 32000000, 'Output too large')
    values = Array.from({ length: h }, () => Array(w).fill(source[0][0]))
  } else if (w * h > 1) check(source.length === h && source[0].length === w, sizeError)
  const ids = data.ids.slice(top, top + values.length)
  const names = cols.slice(left, left + values[0].length).map((c) => c.name)
  return { op: 'Paste cells', ids, names, values }
}

export function replaceCells(t, { ids, names, values }) {
  check(
    Array.isArray(ids) &&
      ids.length &&
      ids.length <= 25 &&
      ids.length === values?.length &&
      new Set(ids).size === ids.length &&
      ids.every((id) => Number.isInteger(id) && t.rows[id]),
    'Check rows',
  )
  check(
    Array.isArray(names) && names.length && new Set(names).size === names.length,
    'Check columns',
  )
  const columns = names.map((h) => t.head.indexOf(h))
  check(
    columns.every((j) => j >= 0 && visible(t, j)),
    'Check columns',
  )
  const rows = t.rows.slice()
  for (const [i, id] of ids.entries()) {
    const row = values[i]
    check(
      Array.isArray(row) &&
        row.length === columns.length &&
        row.every((v) => typeof v === 'string'),
      'Check columns',
    )
    rows[id] = rows[id].slice()
    columns.forEach((j, k) => (rows[id][j] = row[k]))
  }
  return { rows }
}
