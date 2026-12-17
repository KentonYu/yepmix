import type { DataTable } from './tables.ts'

function clean(value: string) {
  const code = value
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
  if (!code)
    throw Error('Each code needs a letter or number. Remove empty options and extra commas.')
  return code
}
function options(text: string) {
  if (!text.trim()) return ['']
  const codes = text.split(',').map(clean)
  if (new Set(codes).size !== codes.length)
    throw Error('Two options produce the same code. Give each variant a different label.')
  return codes
}
export type Rules = {
  attributes: { name: string; values: string }[]
  productLength: number
  optionLength: number
  productLast: boolean
}
export function skus(
  product: string,
  colors: string,
  sizes: string,
  divider: string,
  rules?: Rules,
): DataTable {
  const base = clean(product)
  const attributes = rules?.attributes ?? []
  const header = ['SKU', 'Product code', 'Color', 'Size', ...attributes.map((a) => a.name.trim())]
  if (
    attributes.length > 4 ||
    header.some((h) => !/^[\p{L}\p{N}][\p{L}\p{N} \-_]{0,29}$/u.test(h)) ||
    new Set(header.map((h) => h.toLowerCase())).size !== header.length
  )
    throw Error('Use unique attribute names starting with a letter or number.')
  const lists = [colors, sizes, ...attributes.map((a) => a.values)].map(options)
  if (lists.reduce((n, list) => n * list.length, 1) > 1000)
    throw Error('Generate up to 1,000 variants at a time.')
  const shorten = (s: string, n?: number) => (n ? [...s].slice(0, n).join('') : s)
  const code = shorten(base, rules?.productLength)
  const seen = new Set<string>()
  const rows = lists
    .reduce<string[][]>((rows, list) => rows.flatMap((r) => list.map((x) => [...r, x])), [[]])
    .map((values) => {
      const parts = values.map((v) => shorten(v, rules?.optionLength))
      const sku = (rules?.productLast ? [...parts, code] : [code, ...parts])
        .filter(Boolean)
        .join(divider)
      if ([...sku].length > 64)
        throw Error('Shorten the options so each SKU fits within 64 characters.')
      if (seen.has(sku))
        throw Error('Two options produce the same code. Give each variant a different label.')
      seen.add(sku)
      return [sku, base, ...values]
    })
  return { header, rows }
}
export function catalogRows(tables: DataTable[]): DataTable {
  const cols = new Map<string, string>(),
    seen = new Set<string>()
  for (const t of tables) for (const h of t.header) cols.set(h.toLowerCase(), h)
  if (cols.size > 100 || tables.reduce((n, t) => n + t.rows.length, 0) > 1000)
    throw Error('Generate up to 1,000 variants at a time.')
  const rows = tables.flatMap((t) => {
    const at = t.header.map((h) => h.toLowerCase())
    const indexes = [...cols.keys()].map((h) => at.indexOf(h))
    return t.rows.map((row) => {
      if (seen.has(row[0])) throw Error('This SKU is already in the list.')
      seen.add(row[0])
      return indexes.map((i) => (i < 0 ? '' : row[i]))
    })
  })
  return { header: [...cols.values()], rows }
}
