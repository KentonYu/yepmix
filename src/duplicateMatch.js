import { check } from './data.js'
const tooLarge = 'Use fewer or shorter values for fuzzy matching.'
const bad = 'Check the matching thresholds.'
export const algorithms = ['Exact', 'Levenshtein', 'Jaro-Winkler']

function levenshtein(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 0; i < a.length; i++) {
    let diagonal = i
    row[0] = i + 1
    for (let j = 0; j < b.length; j++) {
      const old = row[j + 1]
      row[j + 1] = Math.min(old + 1, row[j] + 1, diagonal + Number(a[i] !== b[j]))
      diagonal = old
    }
  }
  return Math.max(0, 1 - (2 * row[b.length]) / (a.length + b.length))
}
function jaro(a, b) {
  const radius = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const found = [],
    used = new Uint8Array(b.length)
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - radius); j <= Math.min(b.length - 1, i + radius); j++) {
      if (!used[j] && a[i] === b[j]) {
        found.push(a[i])
        used[j] = 1
        break
      }
    }
  }
  const m = found.length
  if (!m) return 0
  let k = 0,
    different = 0
  for (let j = 0; j < b.length; j++) if (used[j] && b[j] !== found[k++]) different++
  const score = (m / a.length + m / b.length + (m - different / 2) / m) / 3
  if (score <= 0.7) return score
  let prefix = 0
  while (prefix < Math.min(a.length, b.length, 4) && a[prefix] === b[prefix]) prefix++
  return score + 0.1 * prefix * (1 - score)
}
function similarity(a, b, algorithm) {
  if (a === b) return 1
  if (!a || !b || algorithm === 'Exact') return 0
  const fn = algorithm === 'Levenshtein' ? levenshtein : jaro
  return fn(Array.from(a), Array.from(b))
}

// Prim's maximum spanning tree retains only n-1 links. Cutting links below
// the threshold produces the same connected groups as storing every pair.
function tree(values, algorithm) {
  const n = values.length
  const used = new Uint8Array(n)
  const best = new Float64Array(n).fill(-1)
  const links = []
  let work = 0
  for (let i = 0; i < n; i++) {
    let u = -1
    for (let v = 0; v < n; v++) if (!used[v] && (u === -1 || best[v] > best[u])) u = v
    used[u] = 1
    for (let v = 0; v < n; v++) {
      if (used[v] || best[v] === 100) continue
      let sum = 0
      const scores = []
      for (let j = 0; j < values[u].parts.length; j++) {
        const a = values[u].parts[j],
          b = values[v].parts[j]
        work += a === b ? 1 : (1 + a.length) * (1 + b.length)
        check(work <= 250000000, tooLarge)
        const part = similarity(a, b, algorithm) * 100
        scores.push(part)
        sum += part
      }
      const score = sum / scores.length
      if (score > best[v]) {
        best[v] = score
        links[v] = { from: values[u].i, to: values[v].i, score, scores }
      }
    }
  }
  return links.slice(1)
}

export function matchGroups(t, options) {
  const { keys, algorithm, fold, skip, omit = [] } = options
  check(algorithms.includes(algorithm), 'Invalid step')
  check(
    Array.isArray(keys) &&
      keys.length &&
      keys.length <= t.head.length &&
      new Set(keys).size === keys.length,
    'Check columns',
  )
  const columns = keys.map((k) => t.head.indexOf(k))
  check(
    columns.every((i) => i >= 0),
    'Check columns',
  )
  const n = t.rows.length
  check(
    Array.isArray(omit) && omit.every((i) => Number.isInteger(i) && i >= 0 && i < n),
    'Check rows',
  )
  const excluded = new Set(omit)
  const exact = algorithm === 'Exact'
  let threshold = 100
  if (!exact) {
    check(n <= 1500, tooLarge)
    threshold = Number(options.threshold)
    const auto = Number(options.auto)
    check(
      Number.isFinite(threshold) &&
        Number.isFinite(auto) &&
        threshold >= 1 &&
        threshold <= auto &&
        auto <= 100,
      bad,
    )
  }
  const buckets = new Map(),
    values = []
  for (const [i, row] of t.rows.entries()) {
    if (excluded.has(i)) continue
    const parts = columns.map((j) =>
      fold ? row[j].normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : row[j],
    )
    if (skip && parts.some((x) => !x.trim())) continue
    if (exact) {
      const key = JSON.stringify(parts)
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(i)
    } else {
      check(
        parts.every((x) => x.length <= 128),
        tooLarge,
      )
      values.push({ i, parts })
    }
  }
  if (exact)
    return [...buckets.values()]
      .filter((ids) => ids.length > 1)
      .map((ids) => ({ ids, score: 100, edges: [] }))
  const edges = tree(values, algorithm).filter((e) => e.score >= threshold)
  const parent = Int32Array.from({ length: n }, (_, i) => i)
  function root(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  for (const e of edges) parent[root(e.to)] = root(e.from)
  for (const { i } of values) {
    const id = root(i)
    if (!buckets.has(id)) buckets.set(id, { ids: [], score: 100, edges: [] })
    buckets.get(id).ids.push(i)
  }
  for (const edge of edges) {
    const group = buckets.get(root(edge.from))
    group.score = Math.min(group.score, edge.score)
    group.edges.push(edge)
  }
  return [...buckets.values()].filter((g) => g.ids.length > 1)
}
