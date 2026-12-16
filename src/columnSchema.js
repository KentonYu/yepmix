import Decimal from 'decimal.js'
import { check } from './data.js'
import { csvFile } from './duplicateReview.js'
import { dateValue } from './dateValue.js'
import { columnTypes, asBoolean, validType, visible } from './columnTypes.js'

const widthOK = (n) => Number.isInteger(n) && (n === 0 || (n >= 130 && n <= 720))
const invalid = 'Check columns'
export function suggestions(t) {
  const sample = t.rows.slice(0, 100)
  return t.head.map((name, j) => {
    const values = sample.map((r) => r[j]).filter((v) => v.trim())
    if (!values.length) return 'Text'
    if (values.some((v) => v.length > 70 || /[\r\n]/.test(v))) return 'Long text'
    if (
      /(^|[\W_])(id|sku|zip|postcode|postal code|code)($|[\W_])/i.test(name) ||
      values.some((v) => /^0\d/.test(v))
    )
      return 'Text'
    for (const type of ['Email', 'URL', 'Date only', 'Date and time', 'Checkbox', 'Number']) {
      if (values.every((v) => validType(type, v))) return type
    }
    return 'Text'
  })
}
export function identity(type, s) {
  if (type === 'Number' && validType(type, s)) return new Decimal(s).toString()
  if (type === 'Date and time') return dateValue(s) ?? s
  if (type === 'Checkbox') return asBoolean(s) ?? s
  return s
}
// Successful saves and later mutations share the same rules. A rejected
// mutation never replaces the current result or its undo history.
export function columnChecks(t, preview = false) {
  if (!t.properties) return
  let count = 0,
    log
  const examples = []
  function issue(i, j, reason) {
    if (!preview) throw Error('Record ' + (i + 1) + '. ' + reason)
    if (!log) log = csvFile(['Row', 'Column', 'Value', 'Issue'])
    count++
    const col = t.head[j],
      value = t.rows[i][j]
    log.add([String(i + 1), col, value, reason])
    if (examples.length < 10)
      examples.push({ row: i + 1, col, value: value.slice(0, 1000), reason })
  }
  for (const [j, p] of t.properties.entries()) {
    if (!p?.enforce && !p?.unique) continue
    const type = t.types?.[j] ?? 'Text'
    const seen = p.unique ? new Map() : null
    for (const [i, row] of t.rows.entries()) {
      const s = row[j]
      if (!s.trim()) continue
      if (p.enforce && !validType(type, s)) issue(i, j, 'Value does not match the column type.')
      if (seen) {
        const key = identity(type, s)
        if (seen.has(key)) {
          const first = seen.get(key)
          if (first !== null) issue(first, j, 'Duplicate key')
          issue(i, j, 'Duplicate key')
          seen.set(key, null)
        } else seen.set(key, i)
      }
    }
  }
  if (preview) return { count, examples, report: log?.finish() }
}
export function manageColumns(t, columns) {
  check(
    Array.isArray(columns) &&
      columns.length &&
      columns.length <= 100 &&
      columns.some((c) => !c.hidden),
    'Keep at least one visible column.',
  )
  check(columns.length * t.rows.length <= 2000000, 'Use up to 100,000 rows and 2 million cells.')
  const head = columns.map((c) => c.name)
  check(
    head.every((h) => typeof h === 'string' && h.trim()) && new Set(head).size === head.length,
    'Use 1–100 unique, non-empty column headers.',
  )
  const indexes = columns.map((c) => (c.source === null ? -1 : t.head.indexOf(c.source)))
  const used = new Set()
  check(columns.filter((c) => c.unique).length <= 1, 'Choose one unique column.')
  const properties = columns.map(
    ({ source, type, hidden, unique, enforce, width, description }, j) => {
      check(source === null || (indexes[j] >= 0 && !used.has(source)), invalid)
      used.add(source)
      check(
        columnTypes.includes(type) &&
          [hidden, unique, enforce].every((v) => typeof v === 'boolean') &&
          widthOK(width) &&
          typeof description === 'string' &&
          description.length <= 1000,
        invalid,
      )
      // Keep a converter's explicit yes/no mapping until the user assigns
      // the checkbox type or enables validation on this column.
      const aliases =
        type === 'Checkbox' &&
        (enforce || t.types?.[indexes[j]] !== 'Checkbox' || !!t.properties?.[indexes[j]]?.aliases)
      return { hidden, unique, enforce, width, description, aliases }
    },
  )
  const project = (row) => indexes.map((i) => row[i] ?? '')
  const same = indexes.length === t.head.length && indexes.every((j, i) => i === j)
  return {
    ...t,
    head,
    types: columns.map((c) => (c.type === 'Text' ? null : c.type)),
    properties,
    prefix: same ? t.prefix : t.prefix?.map(project),
    rows: same ? t.rows : t.rows.map(project),
  }
}
export function resizeColumn(t, j, width) {
  check(widthOK(width), invalid)
  const properties = t.head.map((_, i) => t.properties?.[i] ?? null)
  properties[j] = { ...properties[j], width }
  return { properties }
}
export function carryProperties(t, out, op) {
  if (!t.properties || out.properties || !out.head || op === 'Rename column') return
  if (op === 'Group and count') {
    out.properties = undefined
    out.prefix = undefined
    return
  }
  const indexes = out.head.map((h) => t.head.indexOf(h))
  out.properties = indexes.map((i) => t.properties[i] ?? null)
  if (!out.properties.some((p) => !p?.hidden))
    out.properties[0] = { ...out.properties[0], hidden: false }
  if (t.prefix && indexes.some((j, i) => i !== j || indexes.length !== t.head.length))
    out.prefix = t.prefix.map((row) => indexes.map((i) => row[i] ?? ''))
}
export function exportColumns(t, opts) {
  if (!opts.visibleOnly) return t
  const indexes = t.head.map((_, i) => i).filter((j) => visible(t, j))
  check(indexes.length, 'Keep at least one visible column.')
  const project = (row) => indexes.map((i) => row[i] ?? '')
  return {
    ...t,
    head: project(t.head),
    prefix: t.prefix?.map(project),
    rows: t.rows.map(project),
    types: t.types && indexes.map((i) => t.types[i]),
    properties: indexes.map((i) => t.properties?.[i]),
  }
}
