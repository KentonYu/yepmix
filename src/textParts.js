// Only literal delimiters and the three documented text operations are
// supported. Recipes and spreadsheet values are never evaluated as code.
export const separators = { tab: '\t', space: ' ', comma: ',', semicolon: ';' }
export const examples = ['LEFT(value, 3)', 'RIGHT(value, 3)', 'MID(value, 2, 3)']
const expressionError = 'Use LEFT(value, 3), RIGHT(value, 3) or MID(value, 2, 3).'
function expression(input) {
  if (typeof input !== 'string') throw Error(expressionError)
  const match = /^(LEFT|RIGHT|MID)\s*\(\s*value\s*,\s*(\d{1,8})(?:\s*,\s*(\d{1,8}))?\s*\)$/i.exec(
    input.trim(),
  )
  if (!match) throw Error(expressionError)
  const mode = match[1].toUpperCase()
  const mid = mode === 'MID'
  if (mid !== (match[3] !== undefined) || (mid && Number(match[2]) === 0))
    throw Error(expressionError)
  const start = mid ? Number(match[2]) - 1 : 0
  const length = Number(mid ? match[3] : match[2])
  return (value) => {
    if (!length) return ['']
    // Work in Unicode code points without allocating one string per character.
    let first = start
    if (mode === 'RIGHT') {
      let size = 0
      for (const _ of value) size++
      first = Math.max(0, size - length)
    }
    let begin = 0,
      end = 0,
      index = 0
    for (const ch of value) {
      if (index === first + length) break
      end += ch.length
      if (index < first) begin = end
      index++
    }
    return [value.slice(begin, end)]
  }
}
export function textParts(action) {
  const { op, value = '', limit, keep } = action
  if (op === 'Extract text')
    return { split: expression(action.expression ?? examples[0]), numbers: [1] }
  const terms = Object.entries(separators)
    .filter(([key]) => action[key] === true)
    .map(([, v]) => v)
  if (value) terms.push(value)
  if (!terms.length) throw Error('Enter a value')
  const rows = op === 'Split into rows'
  const fixed = !rows && limit != null && limit !== ''
  const width = fixed ? Number(limit) : 0
  if (fixed && (!Number.isInteger(width) || width < 1 || width > 100))
    throw Error('Enter a column count from 1 to 100.')
  if (
    width &&
    keep != null &&
    (!Array.isArray(keep) ||
      !keep.length ||
      keep.length > width ||
      new Set(keep).size !== keep.length ||
      keep.some((n) => !Number.isInteger(n) || n < 1 || n > width))
  )
    throw Error('Check columns')
  const numbers = width ? (keep ?? Array.from({ length: width }, (_, i) => i + 1)) : null
  const cap = rows ? 100001 : 101
  if (!width && !action.collapse && terms.length === 1)
    return { split: (s) => s.split(terms[0], cap), numbers }
  // Prefer the longest matching delimiter, independent of selection order.
  const pattern = terms
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&'))
    .join('|')
  if (pattern.length > 1024) throw Error('Invalid delimiter')
  const re = new RegExp('(?:' + pattern + ')' + (action.collapse ? '+' : ''), 'gu')
  function split(text) {
    const parts = []
    let last = 0,
      m
    re.lastIndex = 0
    while (parts.length < (width || cap) - 1 && (m = re.exec(text))) {
      parts.push(text.slice(last, m.index))
      last = re.lastIndex
    }
    parts.push(text.slice(last))
    return numbers ? numbers.map((n) => parts[n - 1] ?? '') : parts
  }
  return { split, numbers }
}
