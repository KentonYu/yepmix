import Papa from 'papaparse'
export function check(ok, message) {
  if (!ok) throw new Error(message)
}
export function table(matrix) {
  const [head, ...rows] = matrix
  check(
    head?.length &&
      head.length <= 100 &&
      head.every((h) => h.trim()) &&
      new Set(head).size === head.length,
    'Use 1–100 unique, non-empty column headers.',
  )
  check(rows.length, 'Include at least one data row below the header.')
  check(
    rows.length <= 100000 && rows.length * head.length <= 2000000,
    'Use up to 100,000 rows and 2 million cells.',
  )
  rows.forEach((row, i) =>
    check(
      row.length === head.length,
      'Wrong number of fields in record ' + (i + 2) + '. Check the delimiter and quoting.',
    ),
  )
  return { head, rows }
}
export function readCSV(text) {
  const config = { skipEmptyLines: true, delimitersToGuess: [',', ';', '\t'] }
  let parsed = Papa.parse(text, config)
  if (parsed.errors.some((e) => e.code === 'UndetectableDelimiter'))
    parsed = Papa.parse(text, { ...config, delimiter: ',' })
  check(
    !parsed.errors.length,
    'Check the CSV quoting and delimiters. ' + (parsed.errors[0]?.message || ''),
  )
  return table(parsed.data)
}
export function csv({ head, rows }, safe = true, delimiter = ',') {
  const protect = (v) =>
    safe && /^(?:[\t\r\n]|[\s\uFEFF]*[=+@-])/.test(v) && !/^[-+]?\d+(\.\d+)?$/.test(v) ? "'" + v : v
  return (
    '\uFEFF' +
    Papa.unparse(
      [head, ...rows].map((row) => row.map(protect)),
      { newline: '\r\n', delimiter },
    )
  )
}
export function save(name, data, type = 'application/octet-stream') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function normalize(v, opt) {
  if (opt.trim) v = v.trim()
  if (opt.fold) v = v.toLowerCase()
  return v
}
export function split(t, col, opt, limit = 200) {
  if (opt.method === 'rows') {
    const size = Number(opt.size)
    check(Number.isInteger(size) && size > 0, 'Enter a positive whole number of rows per file.')
    const count = Math.ceil(t.rows.length / size)
    check(count <= 200, 'Choose a larger row count to stay within 200 groups.')
    return Array.from({ length: count }, (_, i) => {
      const start = i * size,
        end = Math.min(start + size, t.rows.length)
      return {
        value: String(start + 1) + '–' + end,
        name: String(i + 1).padStart(3, '0') + '-rows-' + (start + 1) + '-' + end,
        head: t.head,
        rows: t.rows.slice(start, end),
      }
    })
  }
  const groups = new Map()
  for (const row of t.rows) {
    const key = normalize(row[col], opt)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
    check(
      groups.size <= limit,
      limit === 200
        ? 'More than 200 groups. Choose another column or a smaller file.'
        : 'Use up to 25,000 files',
    )
  }
  return [...groups].map(([value, rows], i) => ({
    value,
    rows,
    head: t.head,
    name:
      String(i + 1).padStart(Math.max(3, String(groups.size).length), '0') +
      '-' +
      (value
        .trim()
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .slice(0, 65) || 'blank'),
  }))
}
export function uniqueName(head, title) {
  let name = title,
    n = 2
  while (head.includes(name)) name = title + ' ' + n++
  return name
}
export function merge(files, opt) {
  const first = files[0].head
  const head = opt.union ? [...new Set(files.flatMap((t) => t.head))] : [...first]
  const rows = []
  check(files.length >= 2, 'Add another CSV file to merge.')
  for (const t of files) {
    const map = head.map((h) => t.head.indexOf(h))
    check(
      opt.union || (t.head.length === head.length && !map.includes(-1)),
      'Headers differ. Select “Include all columns” to fill missing fields with blanks.',
    )
    check(rows.length + t.rows.length <= 100000, 'Use up to 100,000 combined data rows.')
    check(
      head.length <= 100 && (rows.length + t.rows.length) * head.length <= 2000000,
      'The combined table exceeds 100 columns or 2 million cells.',
    )
    for (const r of t.rows)
      rows.push([...map.map((i) => r[i] ?? ''), ...(opt.source ? [t.name] : [])])
  }
  if (opt.source) head.push(uniqueName(head, 'Source file'))
  return opt.distinct
    ? dedupe({ head, rows }, firstIndices(head.length - Number(!!opt.source)), {}).kept
    : { head, rows }
}
const firstIndices = (n) => Array.from({ length: n }, (_, i) => i)
export function dedupe(t, cols, opt) {
  check(cols.length, 'Select a column to check.')
  const keys = t.rows.map((r, i) => {
    const parts = cols.map((j) => normalize(r[j], opt))
    return opt.skipBlank && parts.some((v) => v === '') ? i : JSON.stringify(parts)
  })
  const records = new Map()
  keys.forEach((k, i) => {
    const result = records.get(k)
    if (!result) records.set(k, { index: i, count: 1 })
    else {
      result.count++
      if (opt.keep === 'last') result.index = i
    }
  })
  const kept = { head: t.head, rows: [] },
    removed = { head: t.head, rows: [] }
  t.rows.forEach((r, i) => {
    const { index, count } = records.get(keys[i])
    ;(index === i && (opt.keep !== 'none' || count === 1) ? kept : removed).rows.push(r)
  })
  function audit() {
    const head = t.head.slice()
    head.push(uniqueName(head, 'Decision'), uniqueName(head, 'Group size'))
    const rows = t.rows.map((r, i) => {
      const { index, count } = records.get(keys[i])
      const decision =
        count === 1
          ? 'Unique'
          : index === i && opt.keep !== 'none'
            ? 'Kept duplicate'
            : 'Removed duplicate'
      return [...r, decision, String(count)]
    })
    return { head, rows }
  }
  return { kept, removed, audit }
}
function indexBy(t, col, opt, label) {
  const index = new Map()
  for (const row of t.rows) {
    const id = normalize(row[col], opt)
    if (!id && !opt.compare) continue
    check(id, label + ' contains a blank key.')
    if (index.has(id)) {
      check(
        !opt.compare && ['first', 'last'].includes(opt.dupes),
        label + ' has duplicate keys. Choose another key or resolve duplicates.',
      )
      if (opt.dupes === 'first') continue
    }
    index.set(id, row)
  }
  return index
}
export function lookup(left, right, a, b, cols, opt) {
  check(cols.length, 'Choose at least one field to append.')
  const index = indexBy(right, b, opt, 'Lookup table')
  const head = left.head.slice()
  cols.forEach((j) => head.push(uniqueName(head, right.head[j])))
  check(
    head.length * left.rows.length <= 2000000,
    'Reduce output to 2 million cells by selecting fewer fields.',
  )
  const rows = [],
    missing = []
  let hits = 0
  for (const row of left.rows) {
    const found = index.get(normalize(row[a], opt))
    if (found) hits++
    else missing.push(row)
    if (found || !opt.inner) rows.push([...row, ...cols.map((j) => (found ? found[j] : ''))])
  }
  return { head, rows, hits, missing: { head: left.head, rows: missing } }
}
export function compare(left, right, a, b, opt) {
  const l = indexBy(left, a, { ...opt, compare: true }, 'Original'),
    r = indexBy(right, b, { ...opt, compare: true }, 'Updated')
  const fields = left.head
    .map((h, i) => [h, i, right.head.indexOf(h)])
    .filter(([, i, j]) => i !== a && j >= 0 && j !== b)
  check(fields.length, 'At least one non-key field must have the same name in both sheets.')
  check(
    opt.shared ||
      (fields.length + 1 === left.head.length && left.head.length === right.head.length),
    'Column names differ. Select “Compare shared fields only” or check the headers.',
  )
  const rows = [],
    counts = { Added: 0, Removed: 0, Changed: 0 }
  function add(type, id, h, x, y) {
    counts[type]++
    rows.push([type, id, h, x, y])
  }
  for (const [key, row] of l) {
    const other = r.get(key)
    if (!other) add('Removed', row[a], '', '', '')
    else
      for (const [h, i, j] of fields)
        if (normalize(row[i], opt) !== normalize(other[j], opt))
          add('Changed', row[a], h, row[i], other[j])
  }
  for (const [key, row] of r) if (!l.has(key)) add('Added', row[b], '', '', '')
  return {
    head: ['Status', 'Key', 'Column', 'Original', 'Updated'],
    rows,
    counts,
  }
}
