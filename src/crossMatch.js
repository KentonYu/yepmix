import { check, uniqueName } from './data.js'
import { csvFile } from './duplicateReview.js'
import { matchGroups, scorePairs } from './duplicateMatch.js'
import { usesScores, settings } from './duplicateOptions.js'

const invalid = 'Invalid step'
const columnsError = 'Check columns'
const tooMany = 'Too many pairs. Narrow the matching rules.'
const sourceOf = (plan, id) => plan.sources[id]
const local = (plan, id) => id - plan.offsets[sourceOf(plan, id)]
const row = (plan, id) => plan.tables[sourceOf(plan, id)].rows[local(plan, id)]
const identity = (plan, id) => {
  const source = sourceOf(plan, id)
  return [String(source + 1), plan.tables[source].name, String(local(plan, id) + 1)]
}

export function crossPlan(tables, step) {
  check(tables.length >= 2 && tables.length <= 20 && step.algorithm === 'Per column', invalid)
  check(
    step.maps?.length === tables.length &&
      step.keys?.length &&
      step.maps[0].every((k, j) => k === step.keys[j]),
    columnsError,
  )
  const n = tables.reduce((sum, t) => sum + t.rows.length, 0)
  check(
    n <= 100000 && n * step.keys.length <= 2000000,
    'Use up to 100,000 rows and 2 million cells.',
  )
  const mapped = { head: step.keys, rows: [] }
  const offsets = [],
    sources = new Uint8Array(n)
  for (const [f, t] of tables.entries()) {
    const names = step.maps[f]
    check(
      Array.isArray(names) &&
        names.length === step.keys.length &&
        new Set(names).size === names.length,
      columnsError,
    )
    const cols = names.map((k) => t.head.indexOf(k))
    check(
      cols.every((c) => c >= 0),
      columnsError,
    )
    offsets.push(mapped.rows.length)
    sources.fill(f, mapped.rows.length, mapped.rows.length + t.rows.length)
    for (const values of t.rows) mapped.rows.push(cols.map((j) => values[j]))
  }
  const groups = [],
    membership = new Map()
  for (const group of matchGroups(mapped, step)) {
    const { ids, score } = group
    if (!ids.some((i) => sources[i] !== sources[ids[0]])) continue
    const byFile = new Map()
    for (const i of ids) {
      const f = sources[i]
      if (!byFile.has(f)) byFile.set(f, [])
      byFile.get(f).push(i)
    }
    const g = {
      id: ids[0],
      ids,
      score,
      edges: group.edges,
      byFile,
      low: usesScores(step) && score < Number(step.auto),
    }
    groups.push(g)
    for (const i of ids) membership.set(i, g)
  }
  groups.sort((a, b) => a.score - b.score || a.id - b.id)
  return { tables, step, mapped, offsets, sources, groups, membership }
}

function decision(g, choices) {
  return Object.hasOwn(choices, g.id) ? choices[g.id] : undefined
}
function status(g, choices) {
  const d = decision(g, choices)
  if (d?.type === 'skip') return 'Skipped'
  if (d?.type === 'merge' || d?.type === 'confirm') return 'Ready'
  return g.low ? 'Needs review' : 'Ready'
}
function changes(plan, state) {
  const { mode = 'manual', target = 0, choices = {} } = state
  check(
    ['manual', 'remove', 'keep'].includes(mode) && Number.isInteger(target) && plan.tables[target],
    invalid,
  )
  const changed = new Map()
  for (const g of plan.groups) {
    if (status(g, choices) !== 'Ready') continue
    const d = decision(g, choices)
    if (d?.type === 'merge') {
      check(
        g.ids.includes(d.dest) &&
          Array.isArray(d.values) &&
          d.values.length === row(plan, d.dest).length &&
          d.values.every((x) => typeof x === 'string'),
        invalid,
      )
      for (const id of g.ids) {
        if (id !== d.dest) changed.set(id, null)
        else if (row(plan, id).some((x, j) => x !== d.values[j])) changed.set(id, d.values)
      }
    } else if (mode !== 'manual' && g.byFile.has(target)) {
      // Never remove a group that lacks the requested reference file.
      for (const id of g.ids) {
        if ((sourceOf(plan, id) === target) === (mode === 'remove')) changed.set(id, null)
      }
    }
  }
  return changed
}

export function crossView(plan, state = {}) {
  const { choices = {}, page = 0, offset = 0, query = '', pending = false } = state
  const { tables, groups, membership } = plan
  const changed = changes(plan, state)
  const files = tables.map((t) => ({
    matched: 0,
    review: 0,
    unmatched: t.rows.length,
    pairs: 0,
    clean: t.rows.length,
    changes: 0,
  }))
  let ready = 0,
    removed = 0,
    updated = 0
  const key = query.trim().toLowerCase()
  const visible = []
  for (const g of groups) {
    const ok = status(g, choices) === 'Ready'
    if (ok) ready++
    for (const [f, ids] of g.byFile) {
      const stats = files[f]
      stats[ok ? 'matched' : 'review'] += ids.length
      stats.unmatched -= ids.length
      stats.pairs += ids.length * (g.ids.length - ids.length)
    }
    if (pending && ok) continue
    if (!key || g.ids.some((id) => row(plan, id).some((x) => x.toLowerCase().includes(key))))
      visible.push(g)
  }
  for (const [id, data] of changed) {
    const stats = files[sourceOf(plan, id)]
    stats.changes++
    if (data) updated++
    else {
      stats.clean--
      removed++
    }
  }
  const at = Math.max(0, Math.min(visible.length - 1, page))
  const out = {
    files,
    total: groups.length,
    ready,
    rows: membership.size,
    visible: visible.length,
    page: at,
    removed,
    updated,
  }
  const g = visible[at]
  if (!g) return out
  const start = Math.min(Math.floor((g.ids.length - 1) / 8) * 8, Math.max(0, offset))
  const ref = (id) => ({ file: sourceOf(plan, id), number: local(plan, id) + 1 })
  out.item = {
    links: g.edges
      .slice(start, start + 8)
      .map((e) => ({ from: ref(e.from), to: ref(e.to), scores: e.scores, score: e.score })),
    id: g.id,
    score: g.score,
    status: status(g, choices),
    low: g.low,
    count: g.ids.length,
    offset: start,
    rows: g.ids.slice(start, start + 8).map((id) => ({
      id,
      file: sourceOf(plan, id),
      number: local(plan, id) + 1,
      values: row(plan, id),
    })),
  }
  return out
}

const meta = ['Group', 'Status', 'Group similarity (%)']
function description(step) {
  return step.rules
    .map((r, j) =>
      [
        step.maps.map((m) => m[j]).join(' ↔ '),
        r.method,
        ...(r.minimum !== undefined ? ['minimum ' + r.minimum + '%'] : []),
        ...settings(r.method, step.rules.length > 1)
          .filter(([key]) => r[key])
          .map(([, name]) => name),
      ].join(' · '),
    )
    .join(' / ')
}
const identityHead = ['File ID', 'File', 'Row']
const details = (g, choices) => [String(g.id + 1), status(g, choices), g.score.toFixed(2)]
function allMembers(plan, choices) {
  const { tables, groups } = plan
  const columns = tables.flatMap((t, i) => t.head.map((k) => i + 1 + ' · ' + t.name + ' · ' + k))
  const out = csvFile([...meta, ...identityHead, ...columns])
  const starts = []
  let size = 0
  for (const t of tables) {
    starts.push(size)
    size += t.head.length
  }
  check(size * plan.membership.size <= 10000000, 'Output too large')
  for (const g of groups)
    for (const id of g.ids) {
      const wide = Array(size).fill('')
      const start = starts[sourceOf(plan, id)]
      row(plan, id).forEach((v, j) => (wide[start + j] = v))
      out.add([...details(g, choices), ...identity(plan, id), ...wide])
    }
  return out.finish()
}

export function crossCSV(plan, state, source, kind) {
  const { tables, groups, membership, step } = plan
  const { choices = {} } = state
  if (kind === 'details') return allMembers(plan, choices)
  const t = tables[source]
  check(Number.isInteger(source) && t, invalid)
  const start = plan.offsets[source]
  if (kind === 'clean' || kind === 'changes' || kind === 'unmatched') {
    const log = kind === 'changes'
    const delta = kind === 'unmatched' ? null : changes(plan, state)
    const out = csvFile(
      log
        ? [
            ...identityHead,
            'Group',
            'Change',
            ...t.head.map((k) => 'Before · ' + k),
            ...t.head.map((k) => 'After · ' + k),
          ]
        : t.head,
    )
    for (const [i, data] of t.rows.entries()) {
      const id = start + i
      if (!delta) {
        if (!membership.has(id)) out.add(data)
      } else if (!delta.has(id)) {
        if (!log) out.add(data)
      } else {
        const value = delta.get(id)
        if (log)
          out.add([
            ...identity(plan, id),
            String(membership.get(id).id + 1),
            value ? 'Updated' : 'Removed',
            ...data,
            ...(value ?? t.head.map(() => '')),
          ])
        else if (value) out.add(value)
      }
    }
    return out.finish()
  }
  check(['pairs', 'matched', 'review'].includes(kind), invalid)
  const pairs = kind === 'pairs'
  const other = identityHead.map((k) => 'Matched ' + k)
  const head = pairs
    ? [...meta, ...identityHead, ...other, 'Pair similarity (%)', 'Match reason']
    : [...t.head]
  if (!pairs)
    for (const label of [
      ...identityHead,
      ...meta,
      ...other,
      'Best match (%)',
      'Match count',
      'Match reason',
    ])
      head.push(uniqueName(head, label))
  const out = csvFile(head)
  const direct = scorePairs(plan.mapped, step)
  const simple = !usesScores(step) && !step.rules.some((r) => r.list)
  const reason = description(step)
  let work = 0,
    units = 0
  for (const g of groups) {
    const ids = g.byFile.get(source)
    if (!ids || (!pairs && (kind === 'matched') !== (status(g, choices) === 'Ready'))) continue
    const candidates = g.ids.filter((i) => sourceOf(plan, i) !== source)
    work += ids.length * (simple && !pairs ? 1 : candidates.length)
    check(work <= 500000, tooMany)
    for (const id of ids) {
      let best = -1,
        target
      for (const candidate of candidates) {
        const value = direct(id, candidate)
        if (pairs) {
          units += reason.length
          check(units <= 100 * 1024 ** 2, 'Output too large')
          out.add([
            ...details(g, choices),
            ...identity(plan, id),
            ...identity(plan, candidate),
            value.toFixed(2),
            reason,
          ])
        } else if (value > best) {
          best = value
          target = candidate
          if (best === 100) break
        }
      }
      if (!pairs) {
        units += reason.length
        check(units <= 100 * 1024 ** 2, 'Output too large')
        out.add([
          ...row(plan, id),
          ...identity(plan, id),
          ...details(g, choices),
          ...identity(plan, target),
          best.toFixed(2),
          String(candidates.length),
          reason,
        ])
      }
    }
  }
  return out.finish()
}
