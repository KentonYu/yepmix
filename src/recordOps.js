import { replaceCells } from './cellRange.js'
import Papa from 'papaparse'
import { check, uniqueName } from './data.js'
import { suggestion } from './crossSettings.js'
import { visible } from './columnTypes.js'

const invalid = 'Check rows'
const limit = 'Use up to 100,000 rows and 2 million cells.'
export const recordOps = [
  'Edit record',
  'New record',
  'Merge selected',
  'Paste rows',
  'Paste cells',
]
function selection(t, ids, min = 1) {
  check(
    Array.isArray(ids) &&
      ids.length >= min &&
      ids.length <= t.rows.length &&
      new Set(ids).size === ids.length &&
      ids.every((i) => Number.isInteger(i) && i >= 0 && i < t.rows.length),
    invalid,
  )
  return new Set(ids)
}
export function selectedTable(t, ids, indexes) {
  const wanted = selection(t, ids)
  const rows = indexes.filter((i) => wanted.has(i)).map((i) => t.rows[i])
  check(rows.length === ids.length, invalid)
  return { ...t, rows, prefix: [] }
}

export function mergeOptions(t, ids, primary, page = 0) {
  const set = selection(t, ids, 2)
  if (primary == null) {
    let best = -1
    for (const i of ids) {
      const count = t.rows[i].reduce((n, v) => n + Number(!!v.trim()), 0)
      if (count > best) {
        primary = i
        best = count
      }
    }
  }
  check(set.has(primary) && Number.isInteger(page) && page >= 0 && page * 5 < ids.length, invalid)
  const original = t.rows[primary],
    filled = original.slice(),
    conflict = t.head.map(() => false)
  for (const i of ids) {
    for (const [j, x] of t.rows[i].entries()) {
      if (!x.trim()) continue
      if (!filled[j].trim()) filled[j] = x
      else if (filled[j] !== x) conflict[j] = true
    }
  }
  return {
    primary,
    filled,
    original,
    conflict,
    page,
    items: ids.slice(page * 5, (page + 1) * 5).map((id) => ({ id, values: t.rows[id] })),
  }
}

function pasteGrid(text) {
  check(typeof text === 'string' && text.trim(), 'Enter a value')
  check(new Blob([text]).size <= 20 * 1024 * 1024, 'Output too large')
  const rows = []
  let error = false
  // Quoted tabs and line breaks are part of one cell. Keep empty trailing fields.
  Papa.parse(text.replace(/\r?\n$|\r$/, ''), {
    delimiter: '\t',
    step({ data, errors }, parser) {
      if (
        errors.length ||
        !data.length ||
        data.length > 100 ||
        rows.length > 100000 ||
        (rows.length && data.length !== rows[0].length) ||
        rows.length * data.length > 2000000
      ) {
        parser.abort()
        error = true
      } else rows.push(data)
    },
  })
  check(!error && rows.length > 0, 'Check quotes and delimiters')
  return rows
}
export function pastePreview(t, text, header) {
  const rows = pasteGrid(text)
  const names = header ? rows.shift() : rows[0].map((_, i) => 'Column ' + (i + 1))
  check(rows.length, 'Include at least one data row below the header.')
  const targets = t.head.filter((_, j) => visible(t, j))
  const used = [...t.head],
    assigned = new Set()
  const fields = names.map((name, i) => {
    const guess = header ? (name.trim() ? suggestion(name, targets) : '') : targets[i]
    if (guess && !assigned.has(guess)) {
      assigned.add(guess)
      return { name, to: guess, mode: 'existing' }
    }
    const to = uniqueName(used, name.trim() || 'Column ' + (i + 1))
    used.push(to)
    return { name, to, mode: 'new' }
  })
  return {
    fields,
    count: rows.length,
    sample: rows.slice(0, 4).map((row) => row.map((x) => x.slice(0, 500))),
  }
}
function appendPaste(t, { text, header, fields }) {
  const data = pasteGrid(text)
  if (header) data.shift()
  check(data.length && Array.isArray(fields) && fields.length === data[0].length, 'Check columns')
  const head = t.head.slice(),
    used = new Set()
  const mapping = fields.map(({ mode, to }) => {
    if (mode === 'skip') return -1
    check(typeof to === 'string' && to.trim() && !used.has(to), 'Check columns')
    if (mode === 'new') {
      check(!head.includes(to), 'Check columns')
      head.push(to)
    } else
      check(
        mode === 'existing' && t.head.includes(to) && visible(t, t.head.indexOf(to)),
        'Check columns',
      )
    used.add(to)
    return head.indexOf(to)
  })
  check(used.size && head.length <= 100, 'Check columns')
  check(
    data.length + t.rows.length <= 100000 && (data.length + t.rows.length) * head.length <= 2000000,
    limit,
  )
  const extra = head.length - t.head.length
  const rows = extra ? t.rows.map((r) => [...r, ...Array(extra).fill('')]) : t.rows.slice()
  for (const values of data) {
    const row = head.map(() => '')
    mapping.forEach((j, i) => {
      if (j >= 0) row[j] = values[i]
    })
    rows.push(row)
  }
  return { rows, head }
}

export function recordChange(t, step) {
  if (step.op === 'Paste cells') return replaceCells(t, step)
  if (step.op === 'Paste rows') return appendPaste(t, step)
  const { values, op, row } = step
  check(
    Array.isArray(values) &&
      values.length === t.head.length &&
      values.every((v) => typeof v === 'string'),
    invalid,
  )
  const rows = t.rows.slice()
  if (op === 'New record') rows.push(values.slice())
  else {
    check(Number.isInteger(row) && rows[row], invalid)
    rows[row] = values.slice()
    if (op === 'Merge selected') {
      const set = selection(t, step.ids, 2)
      check(set.has(row) && typeof step.remove === 'boolean', invalid)
      if (step.remove) return { rows: rows.filter((_, i) => i === row || !set.has(i)) }
    } else check(op === 'Edit record', 'Invalid step')
  }
  return { rows }
}
