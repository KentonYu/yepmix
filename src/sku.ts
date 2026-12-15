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
export function skus(
  product: string,
  colors: string,
  sizes: string,
  divider: '-' | '_',
): DataTable {
  const base = clean(product)
  const c = options(colors),
    s = options(sizes)
  if (c.length * s.length > 1000) throw Error('Generate up to 1,000 variants at a time.')
  const rows: string[][] = []
  for (const color of c)
    for (const size of s) {
      const sku = [base, color, size].filter(Boolean).join(divider)
      if ([...sku].length > 64)
        throw Error('Shorten the options so each SKU fits within 64 characters.')
      rows.push([sku, base, color, size])
    }
  return { header: ['SKU', 'Product code', 'Color', 'Size'], rows }
}
