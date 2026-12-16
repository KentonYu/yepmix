import { check, uniqueName } from './data.js'
import { columnTypes, asBoolean, validType } from './columnTypes.js'
import { dateValue } from './dateValue.js'
import { csvFile } from './duplicateReview.js'
import { activeFields, mappingIssue } from './importSettings.js'

function convert(type, s) {
  if (type === 'Text' || type === 'Long text' || !s) return s
  if (!validType(type, s)) return
  if (type === 'Checkbox') return asBoolean(s) ? 'TRUE' : 'FALSE'
  if (type === 'Date and time') return new Date(dateValue(s)).toISOString()
  if (type === 'Number') {
    // Canonical decimal notation without passing long numbers through a float.
    const [integer, fraction] = s.replace(/^[+-]/, '').split('.')
    return (
      (s.startsWith('-') ? '-' : '') +
      (integer.replace(/^0+/, '') || '0') +
      (fraction ? '.' + fraction : '')
    )
  }
  return s
}
export function mappedImport(tables, opts, review = false) {
  const { maps, fields, reject, source } = opts
  check(
    maps.length === tables.length && tables.every((t, i) => maps[i].length === t.head.length),
    'Check columns',
  )
  const issue = mappingIssue(opts)
  check(!issue, issue)
  const ids = activeFields(opts)
  const creation = ids.indexOf(opts.created)
  const head = ids.map((i) => fields[i].name.trim())
  const types = ids.map((i) => fields[i].type)
  check(
    types.every((t) => columnTypes.includes(t)),
    'Check columns',
  )
  if (source) {
    head.push(uniqueName(head, 'Source file'))
    types.push('Text')
  }
  const total = tables.reduce((n, t) => n + t.rows.length, 0)
  check(
    total <= 100000 && total * head.length <= 2000000,
    'Use up to 100,000 rows and 2 million cells.',
  )
  const clip = (s) => (s.length > 120 ? s.slice(0, 120) + '…' : s)
  const rows = [],
    examples = []
  let log,
    issues = 0,
    affected = 0
  for (const [i, table] of tables.entries()) {
    const dest = maps[i].map((k) => ids.indexOf(k))
    for (const [index, record] of table.rows.entries()) {
      const row = Array(head.length).fill('')
      let invalid = false
      for (const [j, k] of dest.entries()) {
        if (k === -1) continue
        const raw = record[j]
        const invalidDate = k === creation && raw.trim() && dateValue(raw) === undefined
        const value = invalidDate ? undefined : convert(types[k], raw)
        if (value === undefined) {
          invalid = true
          issues++
          if (review && (review === 'report' || examples.length < 5)) {
            if (review === 'report')
              log ??= csvFile(['File', 'Sheet', 'Row', 'Column', 'Destination', 'Type', 'Value'])
            const entry = [
              table.name,
              table.sheet,
              String(index + 1),
              table.head[j],
              head[k],
              invalidDate ? 'Created at' : types[k],
              raw,
            ]
            log?.add(entry)
            if (examples.length < 5) examples.push(entry.map(clip))
          }
        }
        row[k] = value ?? raw
      }
      if (invalid) affected++
      if (invalid && reject) continue
      if (source) row[head.length - 1] = table.name
      rows.push(row)
    }
  }
  const summary = { total, accepted: rows.length, affected, issues }
  const table = {
    head,
    rows,
    types: types.map((t) => (t === 'Text' ? null : t)),
    importSummary: summary,
  }
  return {
    table,
    preview: review && {
      ...summary,
      head,
      rows: rows.slice(0, 5).map((r) => r.map(clip)),
      examples,
      report: log?.finish(),
    },
  }
}
