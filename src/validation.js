import Decimal from 'decimal.js'
import { check, csv } from './data.js'

export const types = [
  'Whole number',
  'Decimal number',
  'Date only',
  'Time only',
  'Date and time',
  'Text length',
  'List of values',
]
export const conditions = [
  'Any valid value',
  'Between',
  'Not between',
  'Equals',
  'Not equal',
  'Greater than',
  'At least',
  'Less than',
  'At most',
]
export const actions = ['Report only', 'Clear value', 'Replace value', 'Remove row']
export const interval = (op) => op === 'Between' || op === 'Not between'
const invalid = 'Check the validation rule.'
const reportLimit = 'The validation report is too large. Use fewer rules or rows.'
const maxReport = 100 * 1024 ** 2
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/
const integer = /^[+-]?\d+$/
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/

function date(s) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s) || s.startsWith('0000')) return
  const d = new Date(s + 'T00:00:00Z')
  if (Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s) return s
}
function time(s) {
  if (clock.test(s)) return s.length === 5 ? s + ':00' : s
}
function parse(type, input, bound = false) {
  if (typeof input !== 'string') return
  if (type === 'Text length' && !bound) {
    let n = 0
    for (const _ of input) n++
    return n
  }
  const s = input.trim()
  if (!s) return
  switch (type) {
    case 'Text length':
      return /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : undefined
    case 'Whole number':
      return integer.test(s) ? new Decimal(s) : undefined
    case 'Decimal number':
      return numeric.test(s) ? new Decimal(s) : undefined
    case 'Date only':
      return date(s)
    case 'Time only':
      return time(s)
    case 'Date and time': {
      const day = date(s.slice(0, 10)),
        h = time(s.slice(11))
      if (day && h && (s[10] === ' ' || s[10] === 'T')) return day + 'T' + h
    }
  }
}

function compare(x, y) {
  return Decimal.isDecimal(x) ? x.cmp(y) : x === y ? 0 : x < y ? -1 : 1
}

export function compileRule(rule) {
  const { kind, comparison, value, other, allowBlank } = rule
  check(types.includes(kind), invalid)
  check(allowBlank == null || typeof allowBlank === 'boolean', invalid)
  if (kind === 'List of values') {
    check(typeof value === 'string' && value.length <= 500000, invalid)
    const allowed = new Set(value.split(/\r\n?|\n/).filter((v) => v.trim()))
    check(allowed.size, 'Enter one allowed value per line.')
    return (s) => Boolean(allowBlank && !s.trim()) || allowed.has(s)
  }
  check(conditions.includes(comparison), invalid)
  if (comparison === 'Any valid value') {
    check(kind !== 'Text length', invalid)
    return (input) => Boolean(allowBlank && !input.trim()) || parse(kind, input) !== undefined
  }
  const low = parse(kind, value, true),
    high = interval(comparison) ? parse(kind, other, true) : undefined
  check(low !== undefined && (!interval(comparison) || high !== undefined), invalid)
  if (high !== undefined)
    check(compare(low, high) <= 0, 'The upper bound must be at least the lower bound.')
  return (input) => {
    if (allowBlank && !input.trim()) return true
    const v = parse(kind, input)
    // Malformed values fail even a negative condition such as Not between.
    if (v === undefined) return false
    const c = compare(v, low)
    switch (comparison) {
      case 'Between':
        return c >= 0 && compare(v, high) <= 0
      case 'Not between':
        return c < 0 || compare(v, high) > 0
      case 'Equals':
        return c === 0
      case 'Not equal':
        return c !== 0
      case 'Greater than':
        return c > 0
      case 'At least':
        return c >= 0
      case 'Less than':
        return c < 0
      case 'At most':
        return c <= 0
    }
  }
}

// Row numbers refer to the table entering each rule. Later sorts and deletions
// must not change a recorded failure, even during undo or recipe replay.
export function validateRows(table, rule, preview = false) {
  const { col, kind, comparison, failure, replacement } = rule
  const j = table.head.indexOf(col)
  check(j >= 0, 'Check columns')
  check(actions.includes(failure), invalid)
  if (failure === 'Replace value')
    check(typeof replacement === 'string' && replacement.length > 0, 'Enter a value')
  const matches = compileRule(rule)
  const list = kind === 'List of values'
  const from = list || comparison === 'Any valid value' ? '' : rule.value
  const previous = table.validations ?? []
  const to = !list && interval(comparison) ? rule.other : ''
  const actionValue = failure === 'Replace value' ? replacement : ''
  const rows = [],
    sample = []
  let failed = 0,
    skipped = 0

  // Build the report before applying the change. A report that would exceed
  // the limit must leave both the table and earlier reports untouched.
  const chunks = []
  let batch = [],
    size = previous.at(-1)?.size ?? reportHeader().size
  let units = 0
  function flush() {
    if (!batch.length) return
    const part = new Blob(['\r\n', csv({ head: batch[0], rows: batch.slice(1) }).slice(1)])
    size += part.size
    check(size <= maxReport, reportLimit)
    chunks.push(part)
    batch = []
    units = 0
  }
  const fixed = col.length + from.length + to.length + actionValue.length + 100
  for (let i = 0; i < table.rows.length; i++) {
    const row = table.rows[i],
      v = row[j]
    if (rule.allowBlank && !v.trim()) skipped++
    if (matches(v)) {
      if (!preview) rows.push(row)
      continue
    }
    failed++
    if (sample.length < 5)
      sample.push({ row: i + 1, value: v.length > 180 ? v.slice(0, 180) + '…' : v })
    if (preview) continue
    batch.push([
      String(previous.length + 1),
      String(i + 1),
      col,
      v,
      kind,
      list ? '' : comparison,
      from,
      to,
      failure,
      actionValue,
    ])
    units += fixed + v.length
    if (batch.length >= 1000 || units >= 512 * 1024) flush()
    if (failure === 'Remove row') continue
    if (failure === 'Report only') rows.push(row)
    else {
      const changed = row.slice()
      changed[j] = failure === 'Clear value' ? '' : replacement
      rows.push(changed)
    }
  }
  const summary = {
    col,
    kind,
    comparison: list ? '' : comparison,
    failure,
    failed,
    checked: table.rows.length - skipped,
    skipped,
    sample,
  }
  if (preview) return summary
  flush()
  const report = { summary, size, body: new Blob(chunks) }
  return { rows, validations: [...previous, report] }
}
function reportHeader() {
  const head = [
    'Rule',
    'Row',
    'Column',
    'Original value',
    'Type',
    'Condition',
    'First value',
    'Second value',
    'Action',
    'Replacement',
  ]
  return new Blob([csv({ head, rows: [] })])
}

export function validationCSV(reports, index) {
  check(Array.isArray(reports) && reports.length > 0, invalid)
  check(index == null || (Number.isInteger(index) && reports[index]), invalid)
  const selected = index == null ? reports : [reports[index]]
  return new Blob([reportHeader(), ...selected.map((r) => r.body)], {
    type: 'text/csv;charset=utf-8',
  })
}
