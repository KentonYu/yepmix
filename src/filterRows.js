import Decimal from 'decimal.js'
import { check } from './data.js'
import { dateValue } from './dateValue.js'
import { tests, numberTests, listTests, dateTests, units, noValue } from './editOptions.js'
const bad = 'Check filter'
export function decimal(s) {
  const text = s.trim()
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return new Decimal(text)
}
export function pattern(source, flags) {
  check(source.length > 0 && source.length <= 1024, 'Check the regular expression.')
  try {
    return new RegExp(source, flags)
  } catch {
    throw Error('Check the regular expression.')
  }
}
function cutoff(r, now) {
  const n = Number(r.value)
  check(
    Number.isSafeInteger(n) &&
      n > 0 &&
      units.includes(r.unit) &&
      ['Last', 'Next'].includes(r.direction),
    bad,
  )
  const amount = n * (r.direction === 'Last' ? -1 : 1)
  const date = new Date(now)
  if (r.unit === 'Hours') date.setUTCHours(date.getUTCHours() + amount)
  else if (r.unit === 'Days') date.setUTCDate(date.getUTCDate() + amount)
  else {
    const day = date.getUTCDate()
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth() + amount * (r.unit === 'Years' ? 12 : 1))
    const end = new Date(date)
    end.setUTCMonth(end.getUTCMonth() + 1, 0)
    date.setUTCDate(Math.min(day, end.getUTCDate()))
  }
  check(Number.isFinite(+date), bad)
  return +date
}
function predicate(r, now) {
  const { test, value, fold = true } = r
  check(tests.includes(test) && typeof value === 'string' && typeof fold === 'boolean', bad)
  if (noValue.includes(test)) {
    if (test === 'Invalid email') return (s) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())
    return (s) => Boolean(s.trim()) === (test === 'Is not empty')
  }
  check(value.length > 0, bad)
  if (test === 'Regular expression') {
    const re = pattern(value, fold ? 'iu' : 'u')
    return (s) => re.test(s)
  }
  if (numberTests.includes(test)) {
    const val = decimal(value)
    check(val, bad)
    const compare = ['eq', 'eq', 'gt', 'lt', 'gte', 'lte'][numberTests.indexOf(test)]
    return (s) => {
      const x = decimal(s)
      if (!x) return false
      return x[compare](val) !== (test === 'Number differs')
    }
  }
  if (dateTests.includes(test)) {
    const when = test.endsWith('relative') ? cutoff(r, now) : dateValue(value)
    check(Number.isFinite(when), bad)
    return (s) =>
      test.startsWith('Before') ? dateValue(s.trim()) < when : dateValue(s.trim()) > when
  }
  const norm = (s) => (fold ? s.toLowerCase() : s)
  const q = norm(value)
  if (listTests.includes(test)) {
    const list = new Set(
      q
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
    )
    check(list.size && list.size <= 1000, bad)
    const items = [...list]
    return (s) => {
      const x = norm(s)
      if (test === 'In list' || test === 'Not in list') return list.has(x) === (test === 'In list')
      return items.some((v) => x.includes(v)) === (test === 'Contains any')
    }
  }
  return (s) => {
    const x = norm(s)
    switch (test) {
      case 'Contains':
        return x.includes(q)
      case 'Does not contain':
        return !x.includes(q)
      case 'Equals':
        return x === q
      case 'Not equal':
        return x !== q
      case 'Starts with':
        return x.startsWith(q)
      case 'Ends with':
        return x.endsWith(q)
    }
  }
}
function combine(mode, items, fn) {
  check(
    ['AND', 'OR'].includes(mode) && Array.isArray(items) && items.length && items.length <= 50,
    bad,
  )
  const tests = items.map(fn)
  return mode === 'AND' ? (row) => tests.every((f) => f(row)) : (row) => tests.some((f) => f(row))
}
export function compileFilter(head, filter, now = Date.now()) {
  let count = 0
  return combine(filter.mode, filter.groups, (g) =>
    combine(g.mode, g.rules, (r) => {
      check(++count <= 100, bad)
      const col = head.indexOf(r.col)
      check(col >= 0, 'Check columns')
      const test = predicate(r, now)
      return (row) => test(row[col])
    }),
  )
}
export function rowIds(t, scope = {}) {
  const { ids, query = '', filter, asOf } = scope
  if (ids !== undefined) {
    check(
      Array.isArray(ids) &&
        ids.length &&
        ids.length <= t.rows.length &&
        new Set(ids).size === ids.length &&
        ids.every((i) => Number.isInteger(i) && i >= 0 && i < t.rows.length),
      'Check rows',
    )
    return [...ids].sort((a, b) => a - b)
  }
  check(typeof query === 'string' && (asOf === undefined || Number.isFinite(asOf)), bad)
  const text = query.toLowerCase(),
    matches = filter && compileFilter(t.head, filter, asOf)
  const result = []
  for (const [i, row] of t.rows.entries()) {
    if (matches && !matches(row)) continue
    if (text && !row.some((x) => x.toLowerCase().includes(text))) continue
    result.push(i)
  }
  if (scope.order) {
    const { col, desc } = scope.order
    const j = t.head.indexOf(col)
    check(j >= 0 && typeof desc === 'boolean', bad)
    const cmp = new Intl.Collator(undefined, { numeric: true })
    const values = result.map((id) => {
      const text = t.rows[id][j]
      return { id, text, num: decimal(text) }
    })
    values.sort((a, b) => {
      if (!a.text.trim() || !b.text.trim()) return Number(!a.text.trim()) - Number(!b.text.trim())
      const n =
        a.num && b.num ? a.num.cmp(b.num) : a.num ? -1 : b.num ? 1 : cmp.compare(a.text, b.text)
      return desc ? -n : n
    })
    return values.map((v) => v.id)
  }
  return result
}
