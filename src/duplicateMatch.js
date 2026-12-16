import { checkRules, fieldValue, fieldScore } from './matchValues.js'
import { algorithms, usesScores } from './duplicateOptions.js'
import { check } from './data.js'
const tooLarge = 'Use fewer or shorter values for fuzzy matching.'
const bad = 'Check the matching thresholds.'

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

// A transitive group can contain two records that do not match each
// other directly. Cross-file reports need the pair score, not the group score.
export function scorePairs(table, step) {
  if (!usesScores(step) && !step.rules.some((r) => r.list)) return () => 100
  const cache = new Map()
  const fields = (i) => {
    if (!cache.has(i))
      cache.set(
        i,
        step.rules.map((r, j) => fieldValue(table.rows[i][j], r, usesScores(step))),
      )
    return cache.get(i)
  }
  let budget = 250000000
  return (i, k) => {
    const a = fields(i),
      b = fields(k)
    let sum = 0
    for (let j = 0; j < step.rules.length; j++) {
      const rule = step.rules[j]
      budget -= rule.list
        ? (1 + a[j].length) * (1 + b[j].length)
        : (1 + (a[j][0]?.length ?? 0)) * (1 + (b[j][0]?.length ?? 0))
      check(budget >= 0, 'Too many pairs. Narrow the matching rules.')
      sum += fieldScore(a[j], b[j], rule, similarity)
    }
    return sum / step.rules.length
  }
}

// Prim's maximum spanning tree retains only n-1 links. Cutting links below
// the threshold produces the same connected groups as storing every pair.
function tree(values, algorithm, rules) {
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
      let eligible = true
      for (let j = 0; j < values[u].parts.length; j++) {
        const a = values[u].parts[j],
          b = values[v].parts[j]
        work += rules
          ? (1 + values[u].sizes[j]) * (1 + values[v].sizes[j])
          : a === b
            ? 1
            : (1 + a.length) * (1 + b.length)
        check(work <= 250000000, tooLarge)
        const part = rules
          ? fieldScore(a, b, rules[j], similarity)
          : similarity(a, b, algorithm) * 100
        // The minimum gates direct links only. Pair reports still show the
        // measured similarity of indirect members of a transitive group.
        if (rules?.[j].minimum !== undefined && part + 1e-10 < Number(rules[j].minimum)) {
          eligible = false
          break
        }
        scores.push(part)
        sum += part
      }
      const score = eligible ? sum / scores.length : 0
      if (score > best[v]) {
        best[v] = score
        links[v] = { from: values[u].i, to: values[v].i, score, scores }
      }
    }
  }
  return links.slice(1)
}

// Index all distinct combinations for exact lists. One edge to the first
// owner of a tuple suffices to connect each subsequent matching row.
function listIndex(width) {
  const scores = Array(width).fill(100)
  const first = new Map(),
    edges = []
  let count = 0,
    units = 0
  return {
    edges,
    add(i, parts) {
      const combinations = parts.reduce((n, tokens) => n * tokens.length, 1)
      count += combinations
      units +=
        combinations *
        parts.reduce((sum, tokens) => sum + Math.max(...tokens.map((s) => s.length)) + 3, 0)
      check(count <= 500000 && units <= 50000000, 'Too many values for matching.')
      const seen = new Set()
      for (let k = 0; k < combinations; k++) {
        let x = k
        const key = JSON.stringify(
          parts.map((tokens) => {
            const token = tokens[x % tokens.length]
            x = Math.floor(x / tokens.length)
            return token
          }),
        )
        if (!first.has(key)) first.set(key, i)
        else seen.add(first.get(key))
      }
      for (const from of seen) edges.push({ from, to: i, score: 100, scores })
    },
  }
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
  const custom = algorithm === 'Per column'
  if (custom) checkRules(options)
  const rules = custom ? options.rules : undefined
  const exact = !usesScores(options)
  const indexed = exact && rules?.some((r) => r.list) ? listIndex(keys.length) : null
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
    if (custom) {
      const fields = columns.map((j, k) => fieldValue(row[j], rules[k], !exact))
      if (fields.some((x) => !x) || fields.every((x) => !x.length)) continue
      if (indexed) {
        indexed.add(i, fields)
        values.push({ i })
        continue
      }
      if (!exact) {
        values.push({
          i,
          parts: fields,
          sizes: fields.map((tokens) => tokens.reduce((n, s) => n + s.length + 1, 0)),
        })
        continue
      }
      const key = JSON.stringify(fields.map((x) => x[0]))
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key).push(i)
      continue
    }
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
  if (exact && !indexed)
    return [...buckets.values()]
      .filter((ids) => ids.length > 1)
      .map((ids) => ({ ids, score: 100, edges: [] }))
  const edges = indexed?.edges ?? tree(values, algorithm, rules).filter((e) => e.score >= threshold)
  const parent = Int32Array.from({ length: n }, (_, i) => i)
  function root(x) {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const links = []
  for (const edge of edges) {
    const a = root(edge.from),
      b = root(edge.to)
    if (a === b) continue
    parent[b] = a
    links.push(edge)
  }
  for (const { i } of values) {
    const id = root(i)
    if (!buckets.has(id)) buckets.set(id, { ids: [], score: 100, edges: [] })
    buckets.get(id).ids.push(i)
  }
  for (const edge of links) {
    const group = buckets.get(root(edge.from))
    group.score = Math.min(group.score, edge.score)
    group.edges.push(edge)
  }
  return [...buckets.values()].filter((g) => g.ids.length > 1)
}
