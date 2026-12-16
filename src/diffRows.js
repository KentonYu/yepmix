import { check, normalize } from './data.js'
import { csvFile } from './duplicateReview.js'
import { filters, joins, reports, statuses } from './diffSettings.js'

function clean(value, opts) {
  const text = normalize(value, opts)
  return opts.nulls && /^(?:n\/a|null)?$/i.test(text) ? '' : text
}
function index(table, columns, opts, label) {
  const buckets = new Map()
  const original = label === 'Original'
  for (const [row, cells] of table.rows.entries()) {
    const values = columns.map((j) => clean(cells[j], opts))
    if (!opts.full && values.some((v) => !v.trim()))
      throw Error(
        'Record ' +
          (row + 1) +
          '. ' +
          (original ? 'Original contains a blank key.' : 'Updated contains a blank key.'),
      )
    // Arrays keep composite keys unambiguous even with delimiters in a cell.
    const key = JSON.stringify(values)
    const existing = buckets.get(key)
    if (!opts.full && existing)
      throw Error(
        'Record ' +
          (row + 1) +
          '. ' +
          (original
            ? 'Original has duplicate keys. Choose another key or resolve duplicates.'
            : 'Updated has duplicate keys. Choose another key or resolve duplicates.'),
      )
    if (existing) existing.rows.push(row)
    else buckets.set(key, { rows: [row], cursor: 0 })
  }
  return buckets
}

export function diffPlan(a, b, opts) {
  const { columns, keys, join, full } = opts
  check(joins.includes(join) && columns.length === a.head.length, 'Check columns')
  const mapped = columns.map((h, i) => [i, h ? b.head.indexOf(h) : -1]).filter(([, j]) => j >= 0)
  check(
    mapped.length > 0 &&
      mapped.length === columns.filter(Boolean).length &&
      new Set(columns.filter(Boolean)).size === mapped.length,
    'Check columns',
  )
  const keyPairs = full ? mapped : keys.map((k) => mapped.find(([i]) => a.head[i] === k))
  check(
    keyPairs.length && keyPairs.every(Boolean) && new Set(keyPairs).size === keyPairs.length,
    'Check columns',
  )
  const left = index(
    a,
    keyPairs.map(([i]) => i),
    opts,
    'Original',
  )
  const right = index(
    b,
    keyPairs.map(([, j]) => j),
    opts,
    'Updated',
  )
  const counts = Object.fromEntries(statuses.map((k) => [k, 0]))
  const rows = [],
    used = new Uint8Array(b.rows.length)
  function add(l, r) {
    const changed = []
    if (l != null && r != null)
      for (const [i, j] of mapped)
        if (clean(a.rows[l][i], opts) !== clean(b.rows[r][j], opts)) changed.push(i)
    const status =
      l == null ? 'Added' : r == null ? 'Removed' : changed.length ? 'Changed' : 'Unchanged'
    rows.push({ l, r, status, changed })
    counts[status]++
  }
  for (const [key, bucket] of left) {
    const match = right.get(key)
    for (const l of bucket.rows) {
      const r = match?.rows[match.cursor++]
      if (r != null) {
        used[r] = 1
        add(l, r)
      } else if (join !== 'Inner join') add(l, null)
    }
  }
  if (full) rows.sort((x, y) => x.l - y.l)
  if (join === 'Full outer join') for (let r = 0; r < used.length; r++) if (!used[r]) add(null, r)
  const extra = b.head.map((_, j) => j).filter((j) => !mapped.some((pair) => pair[1] === j))
  const fields = a.head
    .map((_, i) => [i, b.head.indexOf(columns[i])])
    .concat(extra.map((j) => [-1, j]))
  return { a, b, counts, rows, keyPairs, mapped, fields, full }
}
const keyOf = ({ a, b, full, keyPairs }, { l, r }) => {
  if (full) return '#' + (l != null ? l + 1 : r + 1)
  const values = keyPairs.map(([i, j]) => (l == null ? b.rows[r][j] : a.rows[l][i]))
  return values.length === 1 ? values[0] : JSON.stringify(values)
}

function selected(plan, filter) {
  check(filters.includes(filter), 'Check rows')
  return filter === 'All rows'
    ? plan.rows
    : plan.rows.filter((row) =>
        filter === 'Differences' ? row.status !== 'Unchanged' : row.status === filter,
      )
}
export function diffView(plan, { filter = 'Differences', page = 0 } = {}) {
  const { a, b, counts, fields } = plan
  const matches = selected(plan, filter)
  const start = page * 10
  check(
    Number.isSafeInteger(page) && page >= 0 && (page === 0 || start < matches.length),
    'Check rows',
  )
  const clip = (s) => (s?.length > 512 ? s.slice(0, 512) + '…' : s)
  const rows = matches.slice(start, start + 10).map((row) => {
    const { l, r, status, changed } = row
    const values = fields.map(([i, j]) => [
      i,
      j,
      clip(a.rows[l]?.[i]),
      clip(b.rows[r]?.[j]),
      changed.includes(i),
    ])
    const key = plan.full
      ? ''
      : plan.keyPairs
          .map(([i, j]) => a.head[i] + ' · ' + (l == null ? b.rows[r][j] : a.rows[l][i]))
          .join('  /  ')
    return { l, r, status, key: clip(key), values }
  })
  return { counts, rows, filter, page, total: matches.length, all: plan.rows.length }
}

function header(plan, report) {
  if (report === 'Cell changes') return ['Status', 'Key', 'Column', 'Original', 'Updated']
  const base = ['Status', 'Key', 'Original row', 'Updated row', 'Changed fields']
  if (report === 'Side by side')
    for (const [i, j] of plan.fields) {
      if (i >= 0) base.push('Original · ' + plan.a.head[i])
      if (j >= 0) base.push('Updated · ' + plan.b.head[j])
    }
  return base
}
function write(plan, { filter, report }, add) {
  check(reports.includes(report), 'Check format')
  const { a, b, mapped } = plan
  const indexes = new Map(mapped)
  for (const row of selected(plan, filter)) {
    const { l, r, status, changed } = row
    const key = keyOf(plan, row)
    if (report === 'Cell changes') {
      if (status !== 'Changed') add([status, key, '', '', ''])
      else
        for (const i of changed)
          add([status, key, a.head[i], a.rows[l][i], b.rows[r][indexes.get(i)]])
    } else {
      const output = [
        status,
        key,
        l == null ? '' : String(l + 1),
        r == null ? '' : String(r + 1),
        changed.map((i) => a.head[i]).join(', '),
      ]
      if (report === 'Side by side')
        for (const [i, j] of plan.fields) {
          if (i >= 0) output.push(a.rows[l]?.[i] ?? '')
          if (j >= 0) output.push(b.rows[r]?.[j] ?? '')
        }
      add(output)
    }
  }
}
export function diffCsv(plan, opts) {
  check([',', ';', '\t', '|', ':'].includes(opts.delimiter), 'Invalid delimiter')
  const out = csvFile(header(plan, opts.report), opts.delimiter)
  write(plan, opts, (row) => out.add(row))
  return out.finish()
}
export function diffTable(plan, opts) {
  const head = header(plan, opts.report),
    rows = []
  const limit = 'Use up to 100,000 rows and 2 million cells.'
  check(head.length <= 100, limit)
  let units = 0
  write(plan, opts, (row) => {
    rows.push(row)
    check(rows.length <= 100000 && rows.length * head.length <= 2000000, limit)
    for (const v of row) units += v.length
    check(units <= 32000000, 'Output too large')
  })
  return { head, rows }
}
