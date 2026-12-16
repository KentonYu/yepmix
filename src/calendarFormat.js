import { check } from './data.js'
const error = 'Check the date format.'
const months =
  'January February March April May June July August September October November December'.split(' ')
const days = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')
const names = (list, short) => (short ? list.map((x) => x.slice(0, 3)) : list)
const two = (n) => String(n).padStart(2, '0')
const pattern =
  /''|'(?:[^']|'')*'|yyyy|yy|MMMM|MMM|MM|M|EEEE|EEE|dd|d|hh|h|HH|H|mm|m|ss|s|a|[^A-Za-z']/gy
function tokenize(format) {
  check(typeof format === 'string' && format.length > 0 && format.length <= 180, error)
  const tokens = []
  pattern.lastIndex = 0
  while (pattern.lastIndex < format.length) {
    const match = pattern.exec(format)
    check(match, error)
    const word = match[0]
    if (/^[a-z]/i.test(word)) tokens.push({ word })
    else
      tokens.push({
        literal:
          word === "''"
            ? "'"
            : word.startsWith("'")
              ? word.slice(1, -1).replaceAll("''", "'")
              : word,
      })
  }
  return tokens
}
function labels(word) {
  if (word[0] === 'M' && word.length >= 3) return names(months, word === 'MMM')
  if (word[0] === 'E') return names(days, word === 'EEE')
  if (word === 'a') return ['AM', 'PM']
}
export function dateReader(format) {
  const fields = []
  const source = tokenize(format)
    .map(({ word, literal }) => {
      if (!word) return literal.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&')
      const key = word[0]
      check(!fields.some((f) => f.key === key), error)
      const values = labels(word)
      fields.push({ key, word, values })
      if (values) return '(' + values.join('|') + ')'
      return word.length === 1 ? '(\\d{1,2})' : '(\\d{' + word.length + '})'
    })
    .join('')
  const has = (k) => fields.some((f) => f.key === k)
  check(has('y') && has('M') && has('d') && has('h') === has('a') && !(has('h') && has('H')), error)
  const re = new RegExp('^' + source + '$', 'i')
  return (s) => {
    const match = re.exec(s)
    if (!match) return
    const p = { m: 0, s: 0, H: 0 }
    fields.forEach(({ key, word, values }, i) => {
      const v = match[i + 1]
      p[key] = values
        ? values.findIndex((x) => x.toLowerCase() === v.toLowerCase()) + (key === 'M' ? 1 : 0)
        : Number(v)
      if (word === 'yy') p.y += 2000
    })
    if (has('h')) {
      if (p.h < 1 || p.h > 12) return
      p.H = (p.h % 12) + 12 * p.a
    }
    if (p.H > 23 || p.m > 59 || p.s > 59 || p.y < 1) return
    const dt = new Date(0)
    dt.setUTCFullYear(p.y, p.M - 1, p.d)
    dt.setUTCHours(p.H, p.m, p.s, 0)
    if (
      dt.getUTCFullYear() !== p.y ||
      dt.getUTCMonth() + 1 !== p.M ||
      dt.getUTCDate() !== p.d ||
      (has('E') && dt.getUTCDay() !== p.E)
    )
      return
    return +dt
  }
}
export function dateWriter(format) {
  const tokens = tokenize(format)
  check(
    tokens.some((t) => t.word),
    error,
  )
  return (stamp) => {
    const dt = new Date(stamp),
      H = dt.getUTCHours()
    const parts = {
      y: dt.getUTCFullYear(),
      M: dt.getUTCMonth() + 1,
      d: dt.getUTCDate(),
      h: H % 12 || 12,
      H,
      m: dt.getUTCMinutes(),
      s: dt.getUTCSeconds(),
    }
    return tokens
      .map(({ word, literal }) => {
        if (!word) return literal
        const key = word[0]
        if (key === 'y') return String(parts.y).padStart(4, '0').slice(-word.length)
        if (key === 'E') return labels(word)[dt.getUTCDay()]
        if (key === 'M' && word.length >= 3) return labels(word)[parts.M - 1]
        if (key === 'a') return H >= 12 ? 'PM' : 'AM'
        return word.length === 2 ? two(parts[key]) : String(parts[key])
      })
      .join('')
  }
}
