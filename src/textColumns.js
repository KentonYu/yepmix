import { getDomain } from 'tldts'
import { check, uniqueName } from './data.js'

const invalid = 'Check columns'
const overflow = 'Output too large'
const capacity = 'Use up to 100 columns and 2 million cells.'
const emails = /(?<![\w.%+-])[\w.%+-]{1,64}@[\w.-]{1,253}\.[a-z]{2,63}(?![\w-])/gi
const links = /\b(?:https?|ftp):\/\/[^\s<>"']+/gi
function urlDomain(value) {
  try {
    if (!/^(?:https?|ftp):\/\/\S+$/i.test(value)) return ''
    const url = new URL(value)
    return getDomain(url.hostname) || ''
  } catch {
    return ''
  }
}
function emailDomain(value) {
  const address = value.match(emails)?.[0]
  if (address !== value) return ''
  const host = address.slice(address.indexOf('@') + 1)
  return host.split('.').every((s) => s && !s.startsWith('-') && !s.endsWith('-'))
    ? host.toLowerCase()
    : ''
}
const extractors = {
  'Extract emails': (s) => s.match(emails) ?? [],
  'Extract links': (s) => (s.match(links) ?? []).map((x) => x.replace(/[.,;!?:]+$/u, '')),
  Mentions: (s) => s.match(/(?<![\p{L}\p{N}_.%+-])@[\p{L}\p{N}_][\p{L}\p{N}\p{M}_]*/gu) ?? [],
  Hashtags: (s) => s.match(/(?<![\p{L}\p{N}_])#[\p{L}\p{N}_][\p{L}\p{N}\p{M}_]*/gu) ?? [],
  'Email domain': (s) => [emailDomain(s.trim())],
  'Website domain': (s) => [urlDomain(s.trim())],
}

function divider(separators) {
  check(
    Array.isArray(separators) &&
      separators.length > 0 &&
      separators.length <= 12 &&
      separators.every((s) => typeof s === 'string' && s.length > 0 && s.length <= 64),
    'Invalid delimiter',
  )
  const pattern = [...new Set(separators)]
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&'))
    .join('|')
  const re = new RegExp(pattern, 'gu')
  return (value) => value.split(re, 10001).map((s) => s.trim())
}

export function textColumns(t, step, ids, preview = false) {
  const { op, col, sources, separator, extract, distinct, targets = [] } = step
  const source = t.head.indexOf(col)
  const join = op === 'Join columns',
    split = op === 'Split into columns'
  check(source >= 0 && (join || split || op === 'Extract data'), invalid)
  check(ids.length, 'Check rows')
  let compute, suggested
  if (join) {
    check(
      Array.isArray(sources) &&
        sources.length >= 2 &&
        sources.length <= t.head.length &&
        new Set(sources).size === sources.length &&
        sources[0] === col,
      invalid,
    )
    const indexes = sources.map((name) => t.head.indexOf(name))
    check(
      indexes.every((j) => j >= 0),
      invalid,
    )
    check(typeof separator === 'string' && separator.length <= 128, 'Invalid delimiter')
    compute = (row) => {
      const parts = indexes.map((j) => row[j]).filter((s) => s.trim())
      return [(step.dedupe ? [...new Set(parts)] : parts).join(separator)]
    }
    suggested = sources.join(' + ')
  } else if (split) {
    const divide = divider(step.separators)
    compute = (row) => divide(row[source])
  } else {
    check(Object.hasOwn(extractors, extract), invalid)
    compute = (row) => [extractors[extract](row[source]).join(',')]
    suggested = col + ' · ' + extract
  }

  // Resolve outputs by term or position so a recipe cannot silently swap destinations.
  const keys = new Map(),
    distribution = new Map(),
    samples = []
  let total = 0,
    characters = 0
  const data = []
  for (const id of ids) {
    const row = t.rows[id]
    let values = compute(row)
    check(values.length <= 10000, 'Too many terms. Filter the rows or use a different separator.')
    if (split && distinct) values = [...new Set(values.filter(Boolean))]
    total += values.length
    check(total <= 2000000, overflow)
    const pairs = []
    for (const [i, value] of values.entries()) {
      characters += value.length
      check(characters <= 32000000, overflow)
      const key = split && distinct ? value : String(i + 1)
      check(key.length <= 4096, overflow)
      if (!keys.has(key)) {
        check(keys.size < 100, capacity)
        keys.set(key, { key, count: 0 })
      }
      if (value) keys.get(key).count++
      pairs.push([key, value])
    }
    const size = values.filter(Boolean).length
    distribution.set(size, (distribution.get(size) ?? 0) + 1)
    if (samples.length < 5)
      samples.push({
        id,
        source: (join ? sources.map((c) => row[t.head.indexOf(c)]).join(' · ') : row[source]).slice(
          0,
          256,
        ),
        pairs: pairs.map(([k, v]) => [k, v.slice(0, 256)]),
      })
    if (!preview) data.push([id, pairs])
  }
  const headers = [...t.head]
  const fields = Array.from(keys.values(), (field) => {
    const title = suggested ?? (distinct ? field.key : col + ' ' + field.key)
    const name = uniqueName(headers, title.slice(0, 160))
    headers.push(name)
    return { ...field, name }
  })
  if (preview)
    return {
      fields,
      samples,
      count: ids.length,
      distribution: [...distribution].sort(([a], [b]) => a - b),
    }
  check(
    fields.length &&
      Array.isArray(targets) &&
      (!targets.length || targets.length === fields.length),
    invalid,
  )
  const mapped = new Map()
  for (const target of targets) {
    check(keys.has(target.key) && !mapped.has(target.key), invalid)
    mapped.set(target.key, target)
  }
  const head = [...t.head],
    outputs = new Map(),
    used = new Set()
  for (const field of fields) {
    const { mode, name } = mapped.get(field.key) ?? { mode: 'new', name: field.name }
    if (mode === 'skip') continue
    check(typeof name === 'string' && name.trim() && !used.has(name), invalid)
    used.add(name)
    if (mode === 'new') {
      check(!head.includes(name) && name.length <= 240, invalid)
      outputs.set(field.key, head.length)
      head.push(name)
    } else {
      const j = t.head.indexOf(name)
      check(mode === 'existing' && !join && j >= 0 && j !== source, invalid)
      outputs.set(field.key, j)
    }
  }
  check(outputs.size, invalid)
  check(head.length <= 100 && head.length * t.rows.length <= 2000000, capacity)
  const empty = Array(head.length - t.head.length).fill('')
  const rows = t.rows.map((row) => row.concat(empty))
  for (const [id, pairs] of data)
    for (const [key, value] of pairs) {
      const j = outputs.get(key)
      if (j !== undefined && value) rows[id][j] = value
    }
  return { head, rows, ...(t.types ? { types: [...t.types, ...empty.map(() => null)] } : {}) }
}
