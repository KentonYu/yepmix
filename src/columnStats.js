import Decimal from 'decimal.js'
import { check } from './data.js'
import { decimal, rowIds } from './filterRows.js'

// Do not infer amounts from untyped identifiers or zero-padded strings.
export function measureColumn(kind, col, values) {
  if (kind) return kind === 'Number'
  return (
    !/(^|[\W_])(id|sku|zip|postcode|postal code|code)($|[\W_])/i.test(col) &&
    !values.some((s) => /^\s*0\d/.test(s))
  )
}
export function columnStats(table, indexes, { col, ids, separator = '', sensitive = true }) {
  const j = table.head.indexOf(col)
  check(j >= 0, 'Check columns')
  check(typeof separator === 'string' && separator.length <= 64, 'Check format')
  const active = ids?.length ? rowIds(table, { ids }) : indexes
  const counts = new Map()
  const kind = table.types?.[j]
  const measure = measureColumn(
    kind,
    col,
    active.map((id) => table.rows[id][j]),
  )
  const text = !kind || ['Text', 'Long text', 'Email', 'Phone', 'URL'].includes(kind)
  let filled = 0,
    characters = 0,
    words = 0,
    numbers = 0,
    sum = new Decimal(0),
    min,
    max,
    terms = 0
  function add(value) {
    const term = sensitive ? value : value.toLowerCase()
    check(++terms <= 1000000, 'Too many terms. Filter the rows or use a different separator.')
    counts.set(term, (counts.get(term) || 0) + 1)
  }
  for (const id of active) {
    const value = table.rows[id][j].trim()
    if (!value) {
      add('')
      continue
    }
    filled++
    if (text) {
      characters += value.replace(/[\r\n]/g, '').length
      words += value.split(/\s+/u).filter((w) => /[\p{L}\p{N}]/u.test(w)).length || 1
    }
    if (measure) {
      const n = decimal(value)
      if (n) {
        numbers++
        sum = sum.plus(n)
        if (!min || n.lt(min)) min = n
        if (!max || n.gt(max)) max = n
      }
    }
    if (!separator) add(value)
    else {
      const pieces = value.split(separator, 1000001 - terms)
      check(
        pieces.length + terms <= 1000000,
        'Too many terms. Filter the rows or use a different separator.',
      )
      for (const piece of pieces) add(piece.trim())
    }
  }
  const items = Array.from(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10000)
  return {
    items,
    stats: {
      Filled: filled,
      Empty: active.length - filled,
      Distinct: counts.size,
      ...(text ? { Characters: characters, Words: words } : {}),
      ...(numbers
        ? {
            Numbers: numbers,
            Sum: sum.toString(),
            Average: sum.div(numbers).toSignificantDigits(15).toString(),
            Min: min.toString(),
            Max: max.toString(),
          }
        : {}),
    },
  }
}
