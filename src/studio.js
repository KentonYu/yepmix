import { mappedImport } from './importMapping.js'
import { diffPlan, diffTable } from './diffRows.js'
import { measureColumn } from './columnStats.js'
import { recordOps, recordChange } from './recordOps.js'
import { carryProperties, columnChecks, manageColumns, resizeColumn } from './columnSchema.js'
import { typedCell } from './convertValues.js'
import { editTable } from './bulkEdit.js'
import { isTableEdit } from './editOptions.js'
import { company } from './company.js'
export { company }
import { mergeReviewed } from './duplicateReview.js'
import { validateRows } from './validation.js'
import { textParts } from './textParts.js'
import { shortName } from './zipName.js'
import { inserts, readParquet, writeParquet } from './tableFormats.js'
import Papa from 'papaparse'
import { check, table, uniqueName, compare, merge, split } from './data.js'
import { findPhoneNumbersInText, isSupportedCountry } from 'libphonenumber-js/max'
import { zipSync, strToU8 } from 'fflate'

const bytes = (s) => new TextEncoder().encode(s).length
const limit = 'Use up to 100,000 rows and 2 million cells.'
function bounds(n, w) {
  check(n <= 100000 && w <= 100 && n * w <= 2000000, limit)
}
export function validate(t) {
  bounds(t.rows.length, t.head.length)
  check(
    t.head.length &&
      t.head.every((h) => typeof h === 'string' && h.trim()) &&
      new Set(t.head).size === t.head.length,
    'Use 1–100 unique, non-empty column headers.',
  )
  let size = 0
  for (const r of [...(t.prefix || []), t.head, ...t.rows]) {
    for (const x of r) {
      check(typeof x === 'string', 'Invalid step')
      size += x.length
    }
    check(size <= 32000000, 'Output too large')
  }
  columnChecks(t)
  return t
}
export function jsonTable(text, path = '') {
  let records
  try {
    records = JSON.parse(text)
  } catch {
    try {
      records = text
        .split(/\r?\n/)
        .filter((s) => s.trim())
        .map((s) => JSON.parse(s))
    } catch {
      throw Error('Invalid JSON')
    }
  }
  if (path)
    for (const k of path.split('.')) {
      check(records != null && Object.hasOwn(records, k), 'Invalid JSON path')
      records = records[k]
    }
  if (!Array.isArray(records)) records = [records]
  check(records.length <= 100000, limit)
  const keys = new Set()
  const flat = records.map((obj) => {
    const row = new Map()
    function add(v, k, depth) {
      check(depth < 40, 'Invalid JSON')
      check(k.length <= 8192, 'Invalid JSON path')
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length) {
        for (const [key, value] of Object.entries(v)) {
          check(key.length, 'Invalid JSON path')
          add(value, k ? k + '.' + key : key, depth + 1)
        }
      } else {
        check(!row.has(k), 'Duplicate JSON path')
        keys.add(k)
        bounds(records.length, keys.size)
        row.set(k, v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
      }
    }
    check(obj && typeof obj === 'object' && !Array.isArray(obj), 'Invalid JSON')
    add(obj, '', 0)
    return row
  })
  const head = [...keys]
  return table([head, ...flat.map((row) => head.map((k) => row.get(k) ?? ''))])
}
export function parseDelimited(text, { delimiter = '', headers = 1, skip = 0 } = {}) {
  const n = Number(headers)
  check(headers !== '' && Number.isInteger(n) && n >= 0 && n <= 100, 'Check header count')
  check(
    !delimiter || (delimiter.length === 1 && !/["\r\n\0\ufeff]/.test(delimiter)),
    'Invalid delimiter',
  )
  const opts = { skipEmptyLines: true, delimiter, delimitersToGuess: [',', '\t', ';', '|'] }
  let result = Papa.parse(text, opts)
  if (!delimiter && result.errors.some((e) => e.code === 'UndetectableDelimiter'))
    result = Papa.parse(text, { ...opts, delimiter: ',' })
  check(!result.errors.length, 'Check quotes and delimiters')
  check(Number.isInteger(Number(skip)) && Number(skip) >= 0, 'Check rows')
  const data = result.data.slice(Number(skip))
  check(data.length > n, 'Check header count')
  const head = n ? data[n - 1] : data[0].map((_, i) => 'Column ' + (i + 1))
  check(
    data.slice(n).every((r) => r.length === head.length),
    'Check quotes and delimiters',
  )
  return {
    ...table([head, ...data.slice(n)]),
    prefix: data.slice(0, Math.max(0, n - 1)),
    header: n !== 0,
  }
}
export async function loadTables(files, opt) {
  check(
    files.length > 0 &&
      files.length <= 20 &&
      files.reduce((sum, f) => sum + f.size, 0) <= 20 * 1024 ** 2,
    '20 MiB · 20 files',
  )
  let total = 0
  const all = []
  for (const file of files) {
    const buffer = new Uint8Array(await file.arrayBuffer())
    let sheets
    if (/\.parquet$/i.test(file.name)) {
      sheets = [{ sheet: 'Parquet', ...(await readParquet(buffer.buffer)) }]
    } else if (/\.(?:xlsx|xls|xlsb|xlsm|ods)$/i.test(file.name)) {
      sheets = (await import('./excel.js')).openWorkbook(buffer, opt).filter((t) => !t.error)
      check(sheets.length, 'No usable worksheets.')
    } else {
      let text
      try {
        text = new TextDecoder(opt.encoding || 'utf-8', { fatal: true }).decode(buffer)
      } catch {
        throw Error('Check encoding')
      }
      const json = /\.(json|ndjson|jsonl)$/i.test(file.name) || (/^\s*[\[{]/.test(text) && opt.json)
      const t = json ? jsonTable(text, opt.path) : parseDelimited(text, opt)
      sheets = [{ ...t, sheet: json ? 'JSON' : 'CSV' }]
    }
    for (const t of sheets) {
      total += t.rows.length * t.head.length
      check(total <= 2000000, limit)
      t.name = file.name
      validate(t)
    }
    all.push(sheets)
  }
  return all
}
const clean = (v) => v.normalize('NFKC').trim().replace(/\s+/g, ' ')
function domain(v) {
  try {
    return new URL(/^[a-z]+:\/\//i.test(v) ? v : 'https://' + v).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
const validEmail = (s) => /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(s)
const numeric = (s) => s.trim() !== '' && Number.isFinite(Number(s))
export const transforms = {
  'Trim spaces': clean,
  Lowercase: (s) => s.toLowerCase(),
  Uppercase: (s) => s.toUpperCase(),
  'Title case': (s) => s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (m) => m.toUpperCase()),
  'Company name': company,
  Domain: domain,
  'Extract emails': (s) =>
    [...new Set(s.match(/[\w.%+-]+@[\w.-]+\.[a-z]{2,}/gi) || [])].join(' | '),
  'Extract links': (s) => (s.match(/https?:\/\/[^\s<>"']+/gi) || []).join(' | '),
  'Name from email': (s) => (validEmail(s) ? s.split('@')[0].replace(/[._+-]+/g, ' ') : ''),
  'Phone numbers': (s, c) =>
    [...new Set(findPhoneNumbersInText(s, c || undefined).map((x) => x.number.number))].join(' | '),
  Characters: (s) => String(Array.from(s).length),
  Words: (s) => String(s.trim() ? s.trim().split(/\s+/).length : 0),
  'Timestamp to ISO': (s) =>
    /^-?\d{10}(?:\d{3})?$/.test(s)
      ? new Date(Number(s) * (s.replace('-', '').length === 10 ? 1000 : 1)).toISOString()
      : s,
  'Validate email': (s) => (validEmail(s) ? 'Valid' : 'Invalid'),
  'Validate number': (s) => (numeric(s) ? 'Valid' : 'Invalid'),
  'Validate date': (s) =>
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
      ? 'Valid'
      : 'Invalid',
  Required: (s) => (s.trim() ? 'Valid' : 'Invalid'),
}
export const conditions = {
  Contains: (s, q) => s.includes(q),
  Equals: (s, q) => s === q,
  'Not equal': (s, q) => s !== q,
  'Starts with': (s, q) => s.startsWith(q),
  'Ends with': (s, q) => s.endsWith(q),
  'Is empty': (s) => !s.trim(),
  'Is not empty': (s) => !!s.trim(),
  'Greater than': (s, q) => numeric(s) && numeric(q) && Number(s) > Number(q),
  'Less than': (s, q) => numeric(s) && numeric(q) && Number(s) < Number(q),
  'Invalid email': (s) => !validEmail(s),
}
// Best edit distance in a narrow band. Abort early if a match has become impossible.
export function near(a, b, d) {
  if (Math.abs(a.length - b.length) > d) return false
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j),
    now = new Array(b.length + 1)
  for (let i = 1; i <= a.length; i++) {
    now[0] = i
    const lo = Math.max(1, i - d),
      hi = Math.min(b.length, i + d)
    if (lo > 1) now[lo - 1] = d + 1
    let best = i
    for (let j = lo; j <= hi; j++) {
      now[j] = Math.min(prev[j] + 1, now[j - 1] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]))
      best = Math.min(best, now[j])
    }
    if (best > d) return false
    if (hi < b.length) now[hi + 1] = d + 1
    ;[prev, now] = [now, prev]
  }
  return prev[b.length] <= d
}
function duplicates(t, o) {
  const groups = new Map(),
    ids = []
  const cols = o.keys?.length ? o.keys : [o.col]
  const normalize = (x) => (o.fold ? clean(x).toLowerCase() : x)
  check(
    cols.every((k) => t.head.includes(k)),
    'Check columns',
  )
  const ix = cols.map((x) => t.head.indexOf(x))
  const fuzzy = Number(o.distance || 0)
  if (fuzzy)
    check(
      ix.length === 1 && [1, 2].includes(fuzzy) && t.rows.length <= 1500,
      'Fuzzy matching · 1 column · 1,500 rows',
    )
  for (const [i, r] of t.rows.entries()) {
    const parts = ix.map((j) => normalize(r[j]))
    let key = parts.length === 1 ? parts[0] : JSON.stringify(parts)
    if (o.skip && parts.includes('')) key = i
    if (fuzzy && typeof key === 'string' && !groups.has(key)) {
      check(key.length <= 128, 'Fuzzy matching · 128 characters')
      for (const k of groups.keys())
        if (typeof k === 'string' && near(k, key, fuzzy)) {
          key = k
          break
        }
    }
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(i)
    ids.push(groups.get(key))
  }
  if (o.rule === 'Label duplicates') {
    const head = [...t.head, uniqueName(t.head, 'Group')]
    return {
      head: [...head, uniqueName(head, 'Group size')],
      rows: t.rows.map((r, i) => [...r, String(ids[i][0] + 1), String(ids[i].length)]),
    }
  }
  if (o.rule === 'Duplicates only')
    return { head: t.head, rows: t.rows.filter((_, i) => ids[i].length > 1) }
  const rows = []
  for (const indexes of groups.values()) {
    const first = t.rows[indexes[0]]
    if (o.rule === 'Combine values' || o.rule === 'Fill blanks') {
      rows.push(
        first.map((x, j) => {
          const values = indexes.map((i) => t.rows[i][j]).filter((v) => v.trim())
          return o.rule === 'Fill blanks' ? values[0] || '' : [...new Set(values)].join(' | ')
        }),
      )
    } else rows.push(o.rule === 'Keep last' ? t.rows[indexes.at(-1)] : first)
  }
  return {
    head: t.head,
    rows,
    ...(t.dates && ['Combine values', 'Fill blanks'].includes(o.rule)
      ? { origins: [...groups.values()].map((ids) => ids[0]) }
      : {}),
  }
}

export function applyStep(t, o) {
  check(
    o &&
      typeof o === 'object' &&
      typeof (o.value ?? '') === 'string' &&
      typeof (o.other ?? '') === 'string',
    'Invalid step',
  )
  if (o.op === 'Manage columns') return validate(manageColumns(t, o.columns))
  const { head: h, rows: r } = t
  const j = h.indexOf(o.col),
    v = o.value ?? '',
    b = o.other ?? '',
    op = o.op
  check(
    j >= 0 || recordOps.includes(op) || ['Add row', 'Add column', 'Delete rows'].includes(op),
    'Check columns',
  )
  let result
  const rows = r.slice(),
    head = h.slice()
  const change = (row, index, value) => row.map((x, k) => (index === k ? value : x))
  const rewrite = (fn) => r.map((row) => change(row, j, fn(row[j])))
  if (recordOps.includes(op)) result = recordChange(t, o)
  else if (op === 'Resize column') result = resizeColumn(t, j, o.width)
  else if (isTableEdit(o)) result = editTable(t, o)
  else if (op === 'Review duplicates') result = mergeReviewed(t, o)
  else if (op === 'Data validation') result = validateRows(t, o)
  else if (op === 'Edit cell') {
    check(rows[o.row] && typeof v === 'string', 'Check rows')
    rows[o.row] = change(rows[o.row], j, v)
  } else if (op === 'Delete rows') {
    const remove = new Set(o.ids)
    result = { head, rows: r.filter((_, i) => !remove.has(i)) }
  } else if (op === 'Add row') rows.push(h.map(() => ''))
  else if (op === 'Rename column') head[j] = v
  else if (op === 'Add column') {
    check(v.trim(), 'Check columns')
    head.push(v)
    result = { head, rows: r.map((row) => [...row, b]) }
  } else if (['Move left', 'Move right', 'Remove column'].includes(op)) {
    const order = h.map((_, i) => i)
    order.splice(j, 1)
    if (op !== 'Remove column') order.splice(Math.max(0, j + (op === 'Move left' ? -1 : 1)), 0, j)
    const project = (row) => order.map((i) => row[i] ?? '')
    result = { head: project(h), rows: r.map(project) }
  } else if (op === 'Find and replace') {
    check(v.length > 0, 'Enter a value')
    let n = 0
    result = {
      head,
      rows: rewrite((s) => {
        n += s.length + Math.floor(s.length / v.length) * Math.max(0, b.length - v.length)
        check(n <= 32000000, 'Output too large')
        return s.replaceAll(v, () => b)
      }),
    }
  } else if (op === 'Sort') {
    const compare = new Intl.Collator(undefined, { numeric: true })
    rows.sort(
      (a, b) =>
        (o.desc ? -1 : 1) *
        (numeric(a[j]) && numeric(b[j])
          ? Number(a[j]) - Number(b[j])
          : compare.compare(a[j], b[j])),
    )
  } else if (op === 'Filter') {
    check(Object.hasOwn(conditions, o.test), 'Check filter')
    const match = conditions[o.test],
      norm = (s) => (o.fold ? s.toLowerCase() : s)
    result = { head, rows: r.filter((row) => match(norm(row[j]), norm(v))) }
  } else if (op === 'Duplicates') result = duplicates(t, o)
  else if (op === 'Split into rows' || op === 'Split into columns' || op === 'Extract text') {
    const { split: divide, numbers } = textParts(o)
    const out = [],
      origins = []
    let count = 0
    for (const [id, row] of r.entries()) {
      const parts = divide(row[j])
      if (op === 'Split into rows') {
        bounds(out.length + parts.length, h.length)
        count += parts.length * row.reduce((n, x, i) => n + (j === i ? 0 : x.length), 0)
        check(count <= 32000000, 'Output too large')
        for (const p of parts) {
          out.push(change(row, j, p))
          if (t.dates) origins.push(id)
        }
      } else {
        bounds(r.length, h.length + parts.length)
        while (head.length < h.length + parts.length)
          head.push(
            uniqueName(
              head,
              o.col + ' ' + (numbers?.[head.length - h.length] ?? head.length - h.length + 1),
            ),
          )
        out.push([...row, ...parts])
      }
    }
    for (const row of out) while (row.length < head.length) row.push('')
    result = { head, rows: out, ...(origins.length ? { origins } : {}) }
  } else if (op === 'Join columns') {
    const other = h.indexOf(o.second)
    check(other >= 0, 'Check columns')
    head.push(uniqueName(h, o.col + ' + ' + o.second))
    check(v.length * r.length <= 32000000, 'Output too large')
    result = { head, rows: r.map((row) => [...row, [row[j], row[other]].join(v)]) }
  } else if (op === 'Group and count') {
    const groups = new Map()
    for (const row of r) groups.set(row[j], (groups.get(row[j]) || 0) + 1)
    result = {
      head: [o.col, uniqueName([o.col], 'Count')],
      rows: [...groups].map(([x, n]) => [x, String(n)]),
    }
  } else if (op === 'Transform') {
    check(Object.hasOwn(transforms, o.fn), 'Check columns')
    const country = v.trim().toUpperCase()
    if (o.fn === 'Phone numbers')
      check(!country || isSupportedCountry(country), 'Use an ISO country code')
    const fn = (x) => transforms[o.fn](x, country)
    if (o.append) {
      head.push(uniqueName(h, o.col + ' · ' + o.fn))
      result = { head, rows: r.map((row) => [...row, fn(row[j])]) }
    } else result = { head, rows: rewrite(fn) }
  } else throw Error('Invalid step')
  const out = result || { head, rows }
  if (t.types && !out.types && op !== 'Rename column' && out.head) {
    out.types =
      op === 'Group and count'
        ? [t.types[j], 'Number']
        : out.head.map((name) => t.types[h.indexOf(name)] ?? null)
  }
  carryProperties(t, out, op)
  return validate({ ...t, ...out })
}
export function summary(t, col) {
  const index = t.head.indexOf(col)
  const values = t.rows.map((r) => r[index]).filter((x) => x?.trim())
  const numbers = measureColumn(t.types?.[index], col, values)
    ? values.filter(numeric).map(Number)
    : []
  const sum = numbers.reduce((x, y) => x + y, 0)
  return {
    Empty: t.rows.length - values.length,
    Distinct: new Set(values).size,
    ...(numbers.length
      ? {
          Sum: sum,
          Average: sum / numbers.length,
          Min: numbers.reduce((x, y) => Math.min(x, y)),
          Max: numbers.reduce((x, y) => Math.max(x, y)),
        }
      : {}),
  }
}
export function processTables(tables, opts, steps) {
  check(Array.isArray(steps) && steps.length <= 100, '100 steps')
  let t = tables[0]
  if (opts.mapping) t = mappedImport(tables, opts.mapping).table
  else if (opts.diff && opts.comparison) {
    const [a, b] = opts.reverse ? [tables[1], tables[0]] : tables
    t = diffTable(diffPlan(a, b, opts.comparison), opts.output)
  } else if (opts.diff) {
    const [a, b] = tables
    check(a.head.includes(opts.a) && b?.head.includes(opts.b), 'Check columns')
    t = compare(a, b, a.head.indexOf(opts.a), b.head.indexOf(opts.b), opts)
  } else if (tables.length > 1) t = merge(tables, { union: true, source: opts.source })
  for (const step of steps) t = applyStep(t, step)
  return validate(t)
}

function record(r, delimiter, quotes = false) {
  return Papa.unparse(
    [
      r.map((v) =>
        /^(?:[\t\r\n]|[\s\ufeff]*[=+@-])/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v) ? "'" + v : v,
      ),
    ],
    { delimiter, quotes },
  )
}
function opening(t, o) {
  return o.header ? [...(t.prefix || []), t.head] : []
}
function csvText(t, o) {
  const rows = [...opening(t, o), ...t.rows]
  return '\uFEFF' + rows.map((r) => record(r, o.delimiter, o.quotes)).join('\r\n')
}
export function parts(t, o) {
  const n = Number(o.amount),
    count = t.rows.length
  const grouped = []
  const cap = ['csv', 'jsonl', 'json', 'sql'].includes(o.format) ? 25000 : 200
  const max = cap === 200 ? 'Use up to 200 files' : 'Use up to 25,000 files'
  check(count > 0, 'Check rows')
  check(
    ['Rows per file', 'File count', 'File size', 'Split by column', 'Lines per file'].includes(
      o.method,
    ),
    'Check format',
  )
  if (o.method === 'Split by column') {
    const j = t.head.indexOf(o.col)
    check(j >= 0, 'Check columns')
    return split(t, j, o, cap).map((g) => ({ ...t, ...g }))
  }
  check(Number.isSafeInteger(n) && n >= 1, 'Enter a positive whole number')
  if (o.method === 'Lines per file') {
    check(o.format === 'csv', 'Check format')
    let used = 0,
      rows = []
    for (const row of t.rows) {
      const lines = 1 + row.reduce((sum, s) => sum + (s.match(/\r\n|\r|\n/g)?.length || 0), 0)
      if (rows.length && used + lines > n) {
        grouped.push(rows)
        check(grouped.length < cap, max)
        used = 0
        rows = []
      }
      rows.push(row)
      used += lines
    }
    grouped.push(rows)
  } else if (o.method === 'File size') {
    check(o.format === 'csv', 'Check format')
    const prefix = opening(t, o)
    const fixed = bytes(csvText({ ...t, rows: [] }, o)) + (prefix.length ? 2 : 0)
    let size = 0,
      rows = []
    for (const row of t.rows) {
      const length = bytes(record(row, o.delimiter, o.quotes))
      check(fixed + length <= n, 'A record exceeds the file size')
      if (rows.length && size + length + 2 > n) {
        grouped.push(rows)
        check(grouped.length < cap, max)
        rows = []
      }
      size = rows.length ? size + length + 2 : fixed + length
      rows.push(row)
    }
    grouped.push(rows)
  } else {
    const byCount = o.method === 'File count'
    const total = byCount ? n : Math.ceil(count / n)
    check(total <= count, 'Check rows')
    check(total <= cap, max)
    for (let i = 0, start = 0; i < total; i++) {
      const end = start + (byCount ? Math.floor(count / n) + Number(i < count % n) : n)
      grouped.push(t.rows.slice(start, end))
      start = end
    }
  }
  return grouped.map((rows, i) => ({
    ...t,
    name: String(i + 1).padStart(Math.max(3, String(grouped.length).length), '0'),
    rows,
  }))
}
async function sqlite(t) {
  const { default: init } = await import('sql.js/dist/sql-asm-memory-growth.js')
  const SQL = await init()
  const db = new SQL.Database()
  try {
    const names = new Set()
    const fields = t.head.map((h) => {
      const name = uniqueName([...names], h.toLowerCase())
      names.add(name)
      check(!h.includes('\0'), 'Check columns')
      return '"' + (h + name.slice(h.length)).replaceAll('"', '""') + '" TEXT'
    })
    db.run('CREATE TABLE data (' + fields.join(',') + ')')
    db.run('BEGIN')
    const insert = db.prepare('INSERT INTO data VALUES (' + t.head.map(() => '?').join(',') + ')')
    try {
      for (const row of t.rows) insert.run(row)
    } finally {
      insert.free()
    }
    db.run('COMMIT')
    return db.export()
  } finally {
    db.close()
  }
}
export async function encode(t, o) {
  switch (o.format) {
    case 'csv':
      return strToU8(csvText(t, o))
    case 'parquet':
      return writeParquet(t)
    case 'sql':
      return strToU8(inserts(t, o.dialect))
    case 'jsonl':
      return strToU8(
        t.rows
          .map((r) =>
            JSON.stringify(
              Object.fromEntries(
                t.head.map((k, j) => [
                  k,
                  typedCell(r[j], t.types?.[j], false, t.properties?.[j]?.aliases),
                ]),
              ),
            ),
          )
          .join('\n'),
      )
    case 'json':
      return strToU8(
        JSON.stringify(
          t.rows.map((r) =>
            Object.fromEntries(
              t.head.map((k, j) => [
                k,
                typedCell(r[j], t.types?.[j], false, t.properties?.[j]?.aliases),
              ]),
            ),
          ),
          null,
          2,
        ),
      )
    case 'xlsx': {
      const rows = [...opening(t, o), ...t.rows]
      check(
        rows.every((r) => r.every((s) => s.length <= 32767)),
        'Excel cell limit',
      )
      const { utils, write } = await import('@e965/xlsx')
      if (t.types) {
        const start = rows.length - t.rows.length
        for (let i = start; i < rows.length; i++)
          rows[i] = rows[i].map((v, j) =>
            typedCell(v, t.types[j], true, t.properties?.[j]?.aliases),
          )
      }
      const wb = utils.book_new()
      utils.book_append_sheet(wb, utils.aoa_to_sheet(rows), 'Data')
      return new Uint8Array(write(wb, { bookType: 'xlsx', type: 'array', compression: true }))
    }
    case 'sqlite':
      return sqlite(t)
    default:
      throw Error('Check format')
  }
}
export function outputName(group, o) {
  const prefix = (o.prefix || '')
    .trim()
    .replace(/[^\p{L}\p{N}_-]/gu, '_')
    .slice(0, 48)
    .replace(/[\ud800-\udbff]$/, '_')
  return (
    shortName((prefix ? prefix + '-' : '') + group.name.replace(/[\ud800-\udbff]$/, '_'), 240) +
    '.' +
    o.format
  )
}
export async function archive(t, o, groups = parts(t, o)) {
  const files = {}
  let size = 0
  for (const group of groups) {
    const data = await encode(group, o)
    size += data.length
    check(size <= 100 * 1024 ** 2, 'Output too large')
    files[outputName(group, o)] = data
  }
  return zipSync(files, { level: groups.length > 200 ? 0 : 1 })
}
