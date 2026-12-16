import { textColumns } from './textColumns.js'
import { convertValues } from './convertValues.js'
import Decimal from 'decimal.js'
import { Parser } from 'htmlparser2'
import { check } from './data.js'
import { decimal, rowIds, pattern } from './filterRows.js'
import { math, casing, actions } from './editOptions.js'

const invalid = 'Invalid step'
const Max = 32000000
const limit = (n) => check(n <= Max, 'Output too large')
const clean = (s) =>
  s
    .trim()
    .replace(/[^\S\r\n]+/gu, ' ')
    .replace(/(?: *[\r\n]+ *)+/gu, '\n')
const hidden = new Set(['script', 'style', 'template', 'noscript', 'head'])
const blocks = new Set([
  'p',
  'div',
  'br',
  'ul',
  'ol',
  'li',
  'section',
  'article',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'tr',
  'hr',
  'blockquote',
  'pre',
])
function plain(s) {
  let text = '',
    depth = 0
  new Parser({
    onopentag(tag) {
      if (hidden.has(tag)) depth++
      if (depth) return
      if (blocks.has(tag)) text += '\n'
      if (tag === 'li') text += '- '
    },
    ontext(value) {
      if (!depth) text += value
    },
    onclosetag(tag) {
      if (hidden.has(tag)) depth--
      if (!depth && blocks.has(tag)) text += '\n'
      if (!depth && (tag === 'td' || tag === 'th')) text += ' '
    },
  }).end(s)
  return clean(text)
}
const arithmetic = Decimal.clone({ precision: 128 })
function calculate(o) {
  const places = Number(o.places)
  check(
    math.includes(o.math) && decimal(o.value) && o.value.length <= 60,
    'Check the number and decimal places.',
  )
  const y = new arithmetic(o.value.trim())
  if (o.math === 'Divide')
    check(
      o.places !== '' &&
        Number.isInteger(places) &&
        places >= 0 &&
        places <= 30 &&
        (o.reverse || !y.isZero()),
      'Check the number and decimal places.',
    )
  return (s) => {
    if (!decimal(s) || s.length > 60) return
    const x = new arithmetic(s.trim())
    if (o.math === 'Add') return x.plus(y).toFixed()
    if (o.math === 'Subtract') return x.minus(y).toFixed()
    if (o.math === 'Multiply') return x.times(y).toFixed()
    const [a, b] = o.reverse ? [y, x] : [x, y]
    return b.isZero() ? undefined : a.div(b).toFixed(places)
  }
}
function template(value, head) {
  const parts = []
  let start = 0
  for (const m of value.matchAll(/\{\{([^{}]+)\}\}/gu)) {
    const j = head.indexOf(m[1])
    check(j >= 0, 'Check columns')
    parts.push(value.slice(start, m.index), j)
    start = m.index + m[0].length
  }
  if (!parts.length) return () => value
  parts.push(value.slice(start))
  return (_, row) => {
    let s = ''
    for (const p of parts) {
      const next = typeof p === 'number' ? row[p] : p
      limit(s.length + next.length)
      s += next
    }
    return s
  }
}
function transform(o, head) {
  const { action, value = '' } = o
  check(actions.includes(action) && typeof value === 'string', invalid)
  switch (action) {
    case 'Set value':
      return template(value, head)
    case 'Clear value':
      return () => ''
    case 'Math operation':
      return calculate(o)
    case 'Truncate': {
      const length = Number(value)
      check(
        value !== '' && Number.isInteger(length) && length >= 0 && length <= Max,
        'Enter a value',
      )
      return (s) => {
        if (s.length <= length) return s
        const chars = Array.from(s)
        if (chars.length <= length) return s
        let end = length
        if (o.word) while (end && !/\s/u.test(chars[end])) end--
        const cut = chars.slice(0, end).join('')
        return (o.word ? cut.trimEnd() : cut) + (o.dots ? '...' : '')
      }
    }
    case 'Add prefix':
      return (s) => value + s
    case 'Add suffix':
      return (s) => s + value
    case 'Remove symbols':
      return (s) =>
        s
          .replace(o.punctuation ? /[^\p{L}\p{M}\p{N}\p{P}\s]/gu : /[^\p{L}\p{M}\p{N}\s]/gu, '')
          .trim()
    case 'Clean spaces':
      return o.allSpaces ? (s) => s.replace(/\s/gu, '') : clean
    case 'Change case':
      check(casing.includes(o.casing), invalid)
      switch (o.casing) {
        case 'Lowercase':
          return (s) => s.toLowerCase()
        case 'Uppercase':
          return (s) => s.toUpperCase()
        case 'Capitalize first':
          return (s) => s.toLowerCase().replace(/\p{L}/u, (c) => c.toUpperCase())
        case 'Title case':
          return (s) =>
            s.toLowerCase().replace(/(^|[^\p{L}\p{M}\p{N}])\p{L}/gu, (c) => c.toUpperCase())
        case 'Reverse case':
          return (s) =>
            s.replace(/\p{L}/gu, (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()))
      }
      break
    case 'HTML to text':
      return plain
  }
}

const strip = (s) => s.normalize('NFD').replace(/\p{M}/gu, '')
function unaccent(s) {
  if (/^[\x00-\x7F]*$/.test(s)) return { text: s }
  check(s.length <= 2000000, 'Output too large')
  const ends = [0]
  let text = ''
  for (const m of s.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
    const part = strip(m[0])
    text += part
    while (ends.length <= text.length) ends.push(m.index + m[0].length)
    if (!part) ends[ends.length - 1] = m.index + m[0].length
  }
  return { text, ends }
}
// Restrict substitution tokens to the match and its captures. Check lengths
// before concatenating so repeated references cannot allocate unbounded strings.
function replacement(template, m) {
  let out = '',
    start = 0
  for (const ref of template.matchAll(/\$(\$|&|[1-9]\d?|<[^>]+>)/gu)) {
    const id = ref[1]
    let v = ref[0]
    if (id === '$') v = '$'
    else if (id === '&') v = m[0]
    else if (id[0] === '<' && m.groups) v = m.groups[id.slice(1, -1)] ?? ''
    else if (Number(id) < m.length) v = m[Number(id)] ?? ''
    limit(out.length + ref.index - start + v.length)
    out += template.slice(start, ref.index) + v
    start = ref.index + ref[0].length
  }
  return out + template.slice(start)
}
function replacer(o) {
  const { value, other = '', regex, whole, sensitive } = o
  check(typeof value === 'string' && value.length && typeof other === 'string', 'Enter a value')
  const accent = !regex && o.accent
  const literal = (accent ? strip(value) : value).replace(/[.*+?^$()|[\]\\]/g, '\\$&')
  check(literal.length, 'Enter a value')
  let source = regex ? value : literal
  if (!regex && whole) {
    if (/^[\p{L}\p{M}\p{N}_]/u.test(value)) source = '(?<![\\p{L}\\p{M}\\p{N}_])' + source
    if (/[\p{L}\p{M}\p{N}_]$/u.test(value)) source += '(?![\\p{L}\\p{M}\\p{N}_])'
  }
  const re = pattern(source, sensitive ? 'gu' : 'giu')
  return (s) => {
    const { text, ends } = accent ? unaccent(s) : { text: s }
    let start = 0,
      result = '',
      hits = 0
    for (const m of text.matchAll(re)) {
      const a = ends ? ends[m.index] : m.index
      const b = ends ? ends[m.index + m[0].length] : m.index + m[0].length
      const v = regex ? replacement(other, m) : other
      hits++
      limit(result.length + a - start + v.length)
      result += s.slice(start, a) + v
      start = b
    }
    return { value: hits ? result + s.slice(start) : s, hits }
  }
}

export function editTable(t, step, preview = false) {
  const { head, rows } = t
  const ids = rowIds(t, step.scope)
  if (step.textPlan === true) return textColumns(t, step, ids, preview)
  if (step.op === 'Convert values') return convertValues(t, step, ids, preview)
  if (step.op === 'Filter') return { rows: ids.map((i) => rows[i]) }
  const find = step.op === 'Find and replace'
  check(find || step.op === 'Bulk edit', invalid)
  const cols = find ? step.columns : [step.col]
  check(
    Array.isArray(cols) &&
      cols.length &&
      cols.length <= head.length &&
      new Set(cols).size === cols.length,
    'Check columns',
  )
  const indexes = cols.map((c) => head.indexOf(c))
  check(
    indexes.every((j) => j >= 0),
    'Check columns',
  )
  const update = find ? replacer(step) : transform(step, head)
  const out = preview ? null : rows.slice()
  const counts = cols.map(() => 0),
    examples = []
  let units = 0,
    matched = 0,
    hits = 0,
    changed = 0,
    skipped = 0
  for (const i of ids) {
    const row = rows[i]
    let found = false,
      modified = false
    for (const [k, j] of indexes.entries()) {
      const before = row[j]
      const result = update(before, row)
      if (result === undefined) {
        skipped++
        continue
      }
      const after = find ? result.value : result
      const n = find ? result.hits : Number(after !== before)
      if (!n) continue
      counts[k] += n
      hits += n
      found = true
      if (!preview && after !== before) {
        if (!modified) out[i] = row.slice()
        out[i][j] = after
      }
      if (after !== before) modified = true
      units += after.length
      limit(units)
      if (preview && matched < 10)
        examples.push({
          row: i + 1,
          col: head[j],
          before: before.slice(0, 1000),
          after: after.slice(0, 1000),
          shortened: before.length > 1000 || after.length > 1000,
        })
    }
    if (found) matched++
    if (modified) changed++
  }
  if (preview) return { scope: ids.length, matched, hits, counts, changed, skipped, examples }
  return { rows: out }
}
