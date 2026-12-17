import { define, table, group } from '../batch.ts'

export default define(
  'ID Field Value',
  [
    ['P1', 'Color', 'Blue'],
    ['P1', 'Color', 'Red'],
    ['P1', 'Color', 'Red'],
    ['P2', 'Color', 'Blue'],
  ],
  (rows) => {
    const out: (string | number)[][] = [],
      clean: (string | number)[][] = []
    const indexed = rows.map(([id, key, value], i) => ({ id, key, value, line: i + 1 }))
    for (const [, g] of group(indexed, (r) => JSON.stringify([r.id, r.key]))) {
      const alternatives = group(g, (r) => r.value)
      for (const [value, list] of alternatives) {
        const { id, key, line } = list[0]
        if (alternatives.length > 1) out.push([id, key, value, list.length, line])
        else clean.push([id, key, value])
      }
    }
    return [
      table('Exceptions', 'ID Field Value Count Record', out),
      table('Details', 'ID Field Value', clean),
    ]
  },
)
