import { check } from './data.js'
import { csvFile } from './duplicateReview.js'

const invalid = 'Check columns'
const limit = 'Use up to 100,000 rows and 2 million cells.'
function scan(table, keys, options, file, issues) {
  const index = new Map()
  const ids = table.rows.map((r, i) => {
    const values = keys.map((k) => r[k])
    if (values.some((v) => !v.trim())) {
      issues.push([file, String(i + 1), 'Blank key', ...values])
      return null
    }
    const key = JSON.stringify(
      values.map((raw) => {
        const text = options.trim ? raw.trim() : raw
        return options.fold ? text.toLowerCase() : text
      }),
    )
    if (index.has(key)) {
      const first = index.get(key)
      if (first !== null)
        issues.push([
          file,
          String(first + 1),
          'Duplicate key',
          ...keys.map((k) => table.rows[first][k]),
        ])
      issues.push([file, String(i + 1), 'Duplicate key', ...values])
      index.set(key, null)
    } else index.set(key, i)
    return key
  })
  return { index, ids }
}

export function planUpdate(base, input, o) {
  check(['skip', 'fill', 'replace'].includes(o.mode), 'Invalid step')
  check(
    Array.isArray(o.keys) &&
      o.keys.length > 0 &&
      o.keys.length <= base.head.length &&
      Array.isArray(o.fields) &&
      o.fields.length <= input.head.length,
    invalid,
  )
  const left = o.keys.map((k) => base.head.indexOf(k.left))
  const right = o.keys.map((k) => input.head.indexOf(k.right))
  const head = base.head.slice()
  const map = o.fields.map(({ from, to, create }) => {
    check(typeof to === 'string' && to.trim() && typeof create === 'boolean', invalid)
    if (create) {
      check(!head.includes(to), invalid)
      head.push(to)
    } else check(base.head.includes(to), invalid)
    return { i: input.head.indexOf(from), j: head.indexOf(to) }
  })
  for (const list of [
    [...left, ...map.map((x) => x.j)],
    [...right, ...map.map((x) => x.i)],
  ]) {
    check(!list.includes(-1) && new Set(list).size === list.length, invalid)
  }
  check(head.length <= 100, 'Use 1–100 unique, non-empty column headers.')
  const issues = []
  const label = (file, index) =>
    base.name === input.name ? index + 1 + '. ' + file.name : file.name
  const a = scan(base, left, o, label(base, o.base ?? 0), issues)
  const b = scan(input, right, o, label(input, 1 - (o.base ?? 0)), issues)
  const report = () =>
    csvFile(['File', 'Row', 'Issue', ...left.map((i) => 'Key · ' + base.head[i])])
  if (issues.length) {
    return {
      issues: issues.slice(0, 10),
      count: issues.length,
      report() {
        const output = report()
        for (const issue of issues) output.add(issue)
        return output.finish()
      },
    }
  }
  const summary = { matched: 0, updated: 0, added: 0, ignored: 0, unchanged: 0, empty: 0 }
  const extra = head.length - base.head.length
  check(base.rows.length * head.length <= 2000000, limit)
  const rows = base.rows.map((row) => (extra ? [...row, ...Array(extra).fill('')] : row))
  const changes = [],
    examples = []
  for (const [id, values] of input.rows.entries()) {
    const target = a.index.get(b.ids[id])
    const insert = target === undefined
    if (!insert) summary.matched++
    if ((insert && !o.insert) || (!insert && o.mode === 'skip')) {
      summary.ignored++
      continue
    }
    const at = insert ? rows.length : target
    const original = insert ? Array(head.length).fill('') : rows[at]
    const next = original.slice()
    if (insert)
      left.forEach((j, k) => {
        next[j] = values[right[k]]
      })
    let changed = 0
    for (const { i, j } of map) {
      if (!values[i].trim()) {
        if (!insert && original[j].trim()) summary.empty++
        continue
      }
      if (!insert && o.mode === 'fill' && original[j].trim()) continue
      if (original[j] === values[i]) continue
      next[j] = values[i]
      changed++
      if (examples.length < 10)
        examples.push({
          id: id + 1,
          at: at + 1,
          insert,
          column: head[j],
          before: original[j].slice(0, 1000),
          after: next[j].slice(0, 1000),
          shortened: original[j].length > 1000 || next[j].length > 1000,
        })
    }
    if (!insert && !changed) {
      summary.unchanged++
      continue
    }
    if (insert) {
      if (!changed && examples.length < 10)
        examples.push({
          id: id + 1,
          at: at + 1,
          insert,
          column: head[left[0]],
          before: '',
          after: next[left[0]].slice(0, 1000),
          shortened: next[left[0]].length > 1000,
        })
      check(at < 100000 && (at + 1) * head.length <= 2000000, limit)
      summary.added++
    } else summary.updated++
    rows[at] = next
    changes.push({ id, at, insert })
  }
  return {
    summary,
    examples,
    extra,
    table: { ...base, head, rows },
    report() {
      const out = csvFile([
        'Update row',
        'Result row',
        'Action',
        ...head.map((k) => 'Before · ' + k),
        ...head.map((k) => 'After · ' + k),
      ])
      for (const { id, at, insert } of changes)
        out.add([
          String(id + 1),
          String(at + 1),
          insert ? 'Added' : 'Updated',
          ...head.map((_, j) => (insert ? '' : (base.rows[at][j] ?? ''))),
          ...rows[at],
        ])
      return out.finish()
    },
  }
}
export function updatedTable(base, input, step) {
  const plan = planUpdate(base, input, step)
  check(!plan.count, 'Use a unique ID without empty values.')
  return { ...plan.table, updateLog: { ...plan.summary, log: plan.report() } }
}
