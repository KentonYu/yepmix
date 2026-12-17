import { define, table } from '../batch.ts'

export default define(
  'SKU GTIN',
  [
    ['Item1', '4006381333931'],
    ['Item2', '036000291453'],
    ['Item3', '123'],
  ],
  (rows) => {
    const result = rows.map(([sku, raw]) => {
      const code = raw.replace(/[ -]/g, '')
      if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return [sku, raw, '', '']
      const body = code.slice(0, -1)
      let n = 0
      ;[...body].reverse().forEach((v, i) => (n += Number(v) * (i % 2 ? 1 : 3)))
      const digit = String((10 - (n % 10)) % 10)
      return [sku, raw, digit, body + digit]
    })
    return [
      table('Details', 'SKU GTIN Check_digit Candidate', result),
      table(
        'Exceptions',
        'SKU GTIN Check_digit Candidate',
        result.filter((r) => !r[3] || r[1].replace(/[ -]/g, '') !== r[3]),
      ),
    ]
  },
)
