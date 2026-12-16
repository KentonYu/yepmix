import { asBoolean } from './columnTypes.js'
import Decimal from 'decimal.js'
import { check } from './data.js'
import { dateReader, dateWriter } from './calendarFormat.js'
import { dateValue } from './dateValue.js'
import { csvFile } from './duplicateReview.js'

const invalid = 'Invalid step'
function dateInput(o) {
  if (o.input === 'Unix timestamp') {
    check(['Auto', 'Seconds', 'Milliseconds'].includes(o.unit), invalid)
    return (s) => {
      if (!/^-?\d{1,15}$/.test(s)) return
      const n = Number(s)
      return o.unit === 'Milliseconds' || (o.unit === 'Auto' && Math.abs(n) >= 1e11) ? n : n * 1000
    }
  }
  check(o.input === 'Date formats' && typeof o.formats === 'string', invalid)
  const list = o.formats
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  check(list.length && list.length <= 10, 'Check the date format.')
  const readers = list.map((x) => (x === 'ISO' ? dateValue : dateReader(x)))
  return (s) => {
    for (const read of readers) {
      const stamp = read(s)
      if (stamp !== undefined) return stamp
    }
  }
}
function numberInput(o) {
  const comma = o.decimal === 'Comma'
  return (text) => {
    // Match one complete run before validating its separators, to avoid partial amounts.
    const s = o.spaceGroup ? text.replace(/(\d)[ \u00a0\u202f](?=\d)/g, '$1') : text
    const raw = s.match(/[+-]?(?:[.,]?\d+)(?:[.,]\d+)*/)?.[0]
    if (!raw || raw.length > 512) return
    const n = comma ? raw.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : raw
    if (!/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?$/.test(n)) return
    return new Decimal(n.replaceAll(',', '')).toFixed()
  }
}
export function converter(o) {
  switch (o.target) {
    case 'Number':
    case 'Number to text': {
      check(['Comma', 'Dot'].includes(o.decimal), invalid)
      if (o.target === 'Number') return numberInput(o)
      return (s) => {
        if (s.length > 512 || !/^[-+]?(?:\d+\.)?\d+$/.test(s)) return
        const [whole, part] = new Decimal(s).toFixed().split('.')
        const comma = o.decimal === 'Comma'
        const integer = o.group ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, comma ? '.' : ',') : whole
        return part ? integer + (comma ? ',' : '.') + part : integer
      }
    }
    case 'Checkbox': {
      const values = (s) => {
        check(typeof s === 'string' && s.length <= 4096, invalid)
        return new Set(
          s
            .toLowerCase()
            .split(/[,\n]/)
            .map((x) => x.trim())
            .filter(Boolean),
        )
      }
      const yes = values(o.checked),
        no = values(o.unchecked ?? '')
      check(
        yes.size && ![...yes].some((x) => no.has(x)),
        'Use distinct checked and unchecked values.',
      )
      return (s) =>
        yes.has(s.toLowerCase()) ? 'TRUE' : no.has(s.toLowerCase()) ? 'FALSE' : undefined
    }
    case 'Date only':
    case 'Date and time':
    case 'Date to text': {
      const read = dateInput(o)
      const write = o.target === 'Date to text' ? dateWriter(o.format) : null
      return (s) => {
        const stamp = read(s)
        if (stamp === undefined || stamp < -62135596800000 || stamp >= 253402300800000) return
        if (write) return write(stamp)
        const iso = new Date(stamp).toISOString()
        return o.target === 'Date only' ? iso.slice(0, 10) : iso
      }
    }
    default:
      throw Error(invalid)
  }
}

export function convertValues(t, o, ids, preview) {
  const { destination, create } = o
  const head = [...t.head],
    types = t.types?.slice() ?? head.map(() => null)
  const src = head.indexOf(o.col)
  check(
    src >= 0 &&
      typeof create === 'boolean' &&
      typeof destination === 'string' &&
      destination.trim() &&
      create !== head.includes(destination),
    'Check columns',
  )
  check(create || ids.length === t.rows.length, 'Use a new column for a subset of rows.')
  if (create) head.push(destination)
  check(
    head.length <= 100 && t.rows.length * head.length <= 2000000,
    'Use up to 100,000 rows and 2 million cells.',
  )
  const dest = head.indexOf(destination)
  const convert = converter(o)
  types[dest] = o.target.endsWith(' to text') ? null : o.target
  const rows = preview ? null : create ? t.rows.map((r) => [...r, '']) : t.rows.slice()
  const stats = { converted: 0, failed: 0, blank: 0, changed: 0 }
  const issues = preview ? csvFile(['Row', 'Column', 'Value']) : null
  const samples = [],
    blanks = [],
    errors = []
  let size = 0
  for (const id of ids) {
    const row = t.rows[id]
    const raw = row[src],
      s = raw.trim(),
      before = row[dest] ?? ''
    const value = s ? convert(s) : undefined
    const failed = !!s && value === undefined
    if (!s) stats.blank++
    else if (failed) {
      stats.failed++
      issues?.add([String(id + 1), o.col, raw])
    } else stats.converted++
    const after = value ?? (failed && o.clear ? '' : before)
    size += after.length
    check(size <= 32000000, 'Output too large')
    const list = failed ? errors : s ? samples : blanks
    if (preview && list.length < 10)
      list.push({
        id: id + 1,
        raw: raw.slice(0, 1000),
        before: before.slice(0, 1000),
        after: after.slice(0, 1000),
        failed,
        blank: !s,
        shortened: raw.length > 1000 || before.length > 1000 || after.length > 1000,
      })
    if (after !== before) {
      stats.changed++
      if (!preview) {
        if (!create) rows[id] = row.slice()
        rows[id][dest] = after
      }
    }
  }
  if (preview) {
    const n = Math.max(5, 10 - errors.length)
    return {
      ...stats,
      examples: [...samples.slice(0, n), ...errors, ...blanks].slice(0, 10),
      report: stats.failed ? issues.finish() : null,
    }
  }
  return { head, types, rows }
}

// Text that Excel or JSON would round, or that was edited to a noncanonical value,
// stays text. Columns without explicit conversion are never inferred on export.
export function typedCell(value, type, excel = false, aliases = false) {
  if (!type) return value
  if (value === '') return null
  if (type === 'Checkbox') {
    return asBoolean(value, aliases) ?? value
  }
  if (type === 'Number' && value.length <= 512 && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(value)) {
    const n = Number(value)
    const exact = new Decimal(value)
    if (
      Number.isFinite(n) &&
      exact.eq(n) &&
      (!excel || exact.sd() <= 15) &&
      (!Number.isInteger(n) || Number.isSafeInteger(n))
    )
      return n
  }
  if (excel && (type === 'Date only' || type === 'Date and time')) {
    const stamp = dateValue(value)
    if (stamp >= Date.UTC(1900, 2, 1))
      return {
        t: 'n',
        v: stamp / 86400000 + 25569,
        z: type === 'Date only' ? 'yyyy-mm-dd' : 'yyyy-mm-dd hh:mm:ss.000',
      }
  }
  return value
}
