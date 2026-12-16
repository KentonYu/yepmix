import Decimal from 'decimal.js'
import { check, csv } from './data.js'
import { matchGroups } from './duplicateMatch.js'

export const fieldRules = [
  'Needs review',
  'Keep selected',
  'Combine values',
  'Longest',
  'Shortest',
  'Most frequent',
  'Highest',
  'Lowest',
  'Newest',
  'Oldest',
]
export const destinations = [
  'Most complete',
  'Keep first',
  'Keep last',
  'Highest',
  'Lowest',
  'Newest',
  'Oldest',
  'Matching value',
]
const invalid = 'Invalid step'
const dateRules = ['Newest', 'Oldest']
const numericRules = ['Highest', 'Lowest']
const limit = 100 * 1024 ** 2
const has = (o, k) => Object.hasOwn(o, k)
function dateValue(s) {
  if (
    !/^\d{4}-\d\d-\d\d(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)?)?$/.test(
      s,
    )
  )
    return
  const day = new Date(s.slice(0, 10) + 'T00:00:00Z')
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== s.slice(0, 10)) return
  const iso = s.replace(' ', 'T') + (s.length > 10 && !/(?:Z|[+-]\d\d:\d\d)$/.test(s) ? 'Z' : '')
  const value = Date.parse(iso)
  if (Number.isFinite(value)) return value
}
// Ties keep the earliest input row. Invalid values cannot silently win a
// numeric or chronological conflict.
function winner(t, ids, rule, column, match) {
  if (rule === 'Keep first') return ids[0]
  if (rule === 'Keep last') return ids.at(-1)
  let best, index
  const smaller = ['Shortest', 'Lowest', 'Oldest'].includes(rule)
  const counts = new Map()
  for (const i of ids) {
    const row = t.rows[i],
      value = row[column]
    let score
    if (rule === 'Most complete') score = row.reduce((n, s) => n + Number(!!s.trim()), 0)
    else if (rule === 'Matching value') {
      if (value === match) return i
      continue
    } else if (!value?.trim()) continue
    else if (numericRules.includes(rule)) {
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) return
      score = new Decimal(value.trim())
    } else if (dateRules.includes(rule)) {
      score = dateValue(value.trim())
      if (score === undefined) return
    } else if (rule === 'Most frequent') {
      counts.set(value, (counts.get(value) ?? 0) + 1)
      continue
    } else score = Array.from(value).length
    const cmp = best === undefined ? 0 : Decimal.isDecimal(score) ? score.cmp(best) : score - best
    if (best === undefined || (smaller ? cmp < 0 : cmp > 0)) {
      index = i
      best = score
    }
  }
  if (rule === 'Most frequent') {
    for (const i of ids) {
      const score = counts.get(t.rows[i][column])
      if (score > (best ?? 0)) {
        index = i
        best = score
      }
    }
  }
  return index
}

export function rowSpecific(step) {
  return (
    step.op === 'Review duplicates' &&
    (!!step.omit?.length || Object.keys(step.decisions ?? {}).length > 0)
  )
}
function resolve(t, group, o, policies) {
  const { ids, score } = group
  const id = ids[0]
  const decision = o.decisions?.[id] ?? {}
  const picks = decision.picks ?? {}
  const dest = decision.dest ?? winner(t, ids, o.destination, t.head.indexOf(o.by), o.match)
  check(dest == null || ids.includes(dest), invalid)
  const pending = [],
    conflicts = []
  const dateColumn = t.head.indexOf(o.dateColumn)
  const selected = t.rows[dest ?? id]
  const result = selected.map((v, j) => {
    if (o.mode === 'Remove duplicates') return v
    if (has(picks, j)) {
      check(ids.includes(picks[j]), invalid)
      return t.rows[picks[j]][j]
    }
    const filled = ids.filter((i) => t.rows[i][j].trim())
    const distinct = new Set(filled.map((i) => t.rows[i][j]))
    if (distinct.size <= 1) return distinct.size ? t.rows[filled[0]][j] : v
    conflicts.push(j)
    const policy = policies[j]
    if (policy === 'Keep selected') return v
    if (policy === 'Combine values') return [...distinct].join(' | ')
    if (policy !== 'Needs review') {
      const i = winner(t, filled, policy, dateRules.includes(policy) ? dateColumn : j)
      if (i != null) return t.rows[i][j]
    }
    pending.push(j)
    return v
  })
  const low = o.algorithm !== 'Exact' && score < Number(o.auto) && !decision.confirm
  const status = decision.skip
    ? 'Skipped'
    : low || dest == null || pending.length
      ? 'Needs review'
      : 'Ready'
  return { ...group, id, dest, result, conflicts, pending, low, status }
}
export function reviewPlan(t, o, groups = matchGroups(t, o)) {
  check(
    destinations.includes(o.destination) && ['Merge records', 'Remove duplicates'].includes(o.mode),
    invalid,
  )
  check(o.fields && typeof o.fields === 'object' && !Array.isArray(o.fields), invalid)
  const policies = t.head.map((k) => (has(o.fields, k) ? o.fields[k] : 'Needs review'))
  check(
    policies.every((p) => fieldRules.includes(p)),
    invalid,
  )
  if ([...dateRules, ...numericRules, 'Matching value'].includes(o.destination))
    check(t.head.includes(o.by), 'Check columns')
  if (o.mode === 'Merge records' && policies.some((p) => dateRules.includes(p)))
    check(t.head.includes(o.dateColumn), 'Check columns')
  const summary = { groups: groups.length, matched: 0, ready: 0, review: 0, skipped: 0, removed: 0 }
  const items = groups.map((g) => {
    const item = resolve(t, g, o, policies)
    summary.matched += g.ids.length
    if (item.status === 'Ready') {
      summary.ready++
      summary.removed += g.ids.length - 1
    } else if (item.status === 'Skipped') summary.skipped++
    else summary.review++
    return item
  })
  return { items, summary }
}
export function browse(t, plan, view = {}) {
  const { query = '', status = 'All groups', sort = 'Highest risk' } = view
  const q = query.toLowerCase()
  const list = plan.items.filter(
    (g) =>
      (status === 'All groups' || g.status === status) &&
      (!q || g.ids.some((i) => t.rows[i].some((v) => v.toLowerCase().includes(q)))),
  )
  if (sort === 'Largest groups') list.sort((a, b) => b.ids.length - a.ids.length)
  if (sort === 'Highest risk')
    list.sort((a, b) => a.score - b.score || b.pending.length - a.pending.length)
  const focus = view.focus == null ? -1 : list.findIndex((item) => item.id === view.focus)
  const page = focus >= 0 ? focus : Math.max(0, Math.min(view.page ?? 0, list.length - 1))
  const item = list[page]
  const result = { summary: plan.summary, total: list.length, page }
  if (!item) return result
  const { ids, edges, ...detail } = item
  const offset = Math.min(view.offset ?? 0, Math.floor((ids.length - 1) / 10) * 10)
  return {
    ...result,
    item: {
      ...detail,
      count: ids.length,
      offset,
      rows: ids.slice(offset, offset + 10).map((i) => ({ id: i, values: t.rows[i] })),
      links: edges.slice(offset, offset + 10),
    },
  }
}

// Bound each chunk and protect formula-like CSV cells using the standard exporter.
function file(head) {
  let size = 0,
    batch = [],
    units = 0
  const chunks = [csv({ head, rows: [] })]
  size = new Blob(chunks).size
  function flush() {
    if (!batch.length) return
    const part = new Blob(['\r\n', csv({ head: batch[0], rows: batch.slice(1) }).slice(1)])
    size += part.size
    check(size <= limit, 'Output too large')
    chunks.push(part)
    batch = []
    units = 0
  }
  return {
    add(row) {
      batch.push(row)
      units += row.reduce((n, x) => n + x.length + 1, 0)
      if (batch.length >= 500 || units > 512 * 1024) flush()
    },
    finish() {
      flush()
      return new Blob(chunks, { type: 'text/csv;charset=utf-8' })
    },
  }
}
export function groupCSV(t, plan) {
  const out = file([
    'Group',
    'Row',
    'Similarity (%)',
    'Status',
    'Destination row',
    ...t.head.map((h) => 'Source · ' + h),
  ])
  for (const g of plan.items) {
    for (const i of g.ids)
      out.add([
        String(g.id + 1),
        String(i + 1),
        g.score.toFixed(2),
        g.status,
        g.dest == null ? '' : String(g.dest + 1),
        ...t.rows[i],
      ])
  }
  return out.finish()
}
export function mergeReviewed(t, o) {
  const plan = reviewPlan(t, o)
  const log = file([
    'Group',
    'Row',
    'Change',
    'Destination row',
    ...t.head.map((h) => 'Before · ' + h),
    ...t.head.map((h) => 'After · ' + h),
  ])
  const changes = new Map()
  for (const g of plan.items) {
    if (g.status !== 'Ready') continue
    for (const i of g.ids) {
      const keep = i === g.dest
      if (keep && t.rows[i].every((v, j) => v === g.result[j])) continue
      changes.set(i, keep ? g.result : null)
      log.add([
        String(g.id + 1),
        String(i + 1),
        keep ? 'Updated' : 'Removed',
        String(g.dest + 1),
        ...t.rows[i],
        ...g.result,
      ])
    }
  }
  check(changes.size > 0, 'No groups are ready.')
  return {
    rows: t.rows.map((r, i) => (changes.has(i) ? changes.get(i) : r)).filter(Boolean),
    lastMerge: { ...plan.summary, changes: changes.size, log: log.finish() },
  }
}
