import { define, table } from '../batch.ts'

export default define(
  'Email',
  [['Ada@Shop.com'], ['ada@shop.com'], ['bad@'], ['bob@demo.org']],
  (rows) => {
    const keep: (string | number)[][] = [],
      invalid: (string | number)[][] = [],
      dupes: (string | number)[][] = [],
      seen = new Map<string, number>()
    rows.forEach(([value], i) => {
      const [local, domain, ...other] = value.split('@')
      if (
        !local ||
        !domain ||
        other.length ||
        value.length > 254 ||
        local.length > 64 ||
        !domain.includes('.') ||
        !domain.split('.').every((s) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(s)) ||
        !local.split('.').every((s) => /^[a-z0-9!#$%&'*+/=?^_{|}~-]+$/i.test(s))
      )
        invalid.push([value, i + 1])
      else {
        const first = seen.get(value.toLowerCase())
        if (first) dupes.push([value, i + 1, first])
        else {
          seen.set(value.toLowerCase(), i + 1)
          keep.push([local + '@' + domain.toLowerCase(), domain.toLowerCase(), i + 1])
        }
      }
    })
    return [
      table('Details', 'Email Domain Record', keep),
      table('Exceptions', 'Email Record', invalid),
      table('Duplicates', 'Email Record First_record', dupes),
    ]
  },
)
