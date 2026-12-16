import { check } from './data.js'
import { identity } from './columnSchema.js'
import { validType } from './columnTypes.js'
import { csvFile } from './duplicateReview.js'
import { validate } from './studio.js'
import { createEntry, commitCollections, readCollection, snapshot } from './localCollections.js'

const bad = 'Check columns'
export function transferRows(
  source,
  dest,
  { ids, fields, move },
  review = false,
  now = Date.now(),
) {
  check(
    ids.length &&
      new Set(ids).size === ids.length &&
      ids.every((id) => Number.isInteger(id) && source.rows[id]),
    'Check rows',
  )
  const names = fields.filter(Boolean)
  check(
    fields.length === source.head.length &&
      names.length &&
      new Set(names).size === names.length &&
      names.every((h) => dest.head.includes(h)),
    bad,
  )
  check(!move || fields.every(Boolean), 'Map every column to move rows.')
  const indexes = fields.map((h) => dest.head.indexOf(h))
  const unique = dest.properties?.findIndex((p) => p?.unique) ?? -1
  const keyType = dest.types?.[unique] || 'Text'
  const conflicts = new Set(),
    issues = [],
    examples = []
  let log
  function reject(id, j, value, reason) {
    if (conflicts.has(id)) return
    conflicts.add(id)
    if (!review) return
    const name = dest.head[j]
    if (issues.length < 6) issues.push({ row: id + 1, name, value: value.slice(0, 100), reason })
    log ??= csvFile(['Row', 'Column', 'Value', 'Issue'])
    log.add([String(id + 1), name, value, reason])
  }
  if (unique >= 0 && indexes.includes(unique)) {
    const col = indexes.indexOf(unique)
    const existing = new Set(
      dest.rows
        .map((r) => r[unique])
        .filter((s) => s.trim())
        .map((v) => identity(keyType, v)),
    )
    const first = new Map()
    for (const id of ids) {
      const value = source.rows[id][col]
      if (!value.trim()) continue
      const key = identity(keyType, value)
      if (existing.has(key)) reject(id, unique, value, 'Duplicate key')
      else if (first.has(key)) {
        const prior = first.get(key)
        reject(prior, unique, source.rows[prior][col], 'Duplicate key')
        reject(id, unique, value, 'Duplicate key')
      } else first.set(key, id)
    }
  }
  const checks = indexes.map((j, i) => [i, j]).filter(([, j]) => dest.properties?.[j]?.enforce)
  for (const id of ids) {
    for (const [i, j] of checks) {
      const s = source.rows[id][i]
      if (s.trim() && !validType(dest.types?.[j] || 'Text', s)) {
        reject(id, j, s, 'Value does not match the column type.')
        break
      }
    }
  }
  const ready = new Set(ids.filter((id) => !conflicts.has(id)))
  const total = dest.rows.length + ready.size
  check(
    total <= 100000 && total * dest.head.length <= 2000000,
    'Use up to 100,000 rows and 2 million cells.',
  )
  const rows = dest.rows.slice()
  const dates = dest.dates?.slice() || dest.rows.map(() => [now, now])
  for (const id of ready) {
    const row = dest.head.map(() => '')
    indexes.forEach((j, i) => {
      if (j >= 0) row[j] = source.rows[id][i]
    })
    rows.push(row)
    dates.push(move && source.dates ? source.dates[id] : [now, now])
    if (review && examples.length < 3) examples.push(row.map((s) => s.slice(0, 100)))
  }
  return {
    destination: validate({ ...dest, rows, dates }),
    original: move
      ? {
          ...source,
          ...(source.dates ? { dates: source.dates.filter((_, i) => !ready.has(i)) } : {}),
          rows: source.rows.filter((_, i) => !ready.has(i)),
        }
      : source,
    summary: {
      ready: ready.size,
      blocked: conflicts.size,
      issues,
      examples,
      report: log?.finish(),
    },
  }
}

export async function transferCollection(source, d, review) {
  const { active, target, opts } = d
  check(target.id && active?.id !== target.id && (!opts.move || active?.id), 'Check rows')
  const stored = await readCollection(target)
  const { destination, original, summary } = transferRows(source, stored.table, opts, review)
  if (review) return summary
  check(summary.ready && (!summary.blocked || opts.skip), 'Check rows')
  const content = snapshot(destination, stored.saved)
  const next = createEntry(target, content, target)
  const writes = [{ entry: next, content }]
  const expected = [target]
  let entry
  if (opts.move) {
    const src = snapshot(original, d.saved)
    entry = createEntry(active, src, active)
    writes.push({ entry, content: src })
    expected.push(active)
  }
  await commitCollections({ expected, writes })
  return {
    entry,
    target: next,
    original: opts.move ? writes[1].content.table : null,
    ready: summary.ready,
    blocked: summary.blocked,
  }
}
