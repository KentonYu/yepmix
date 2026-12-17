import { define, table, distinct } from '../batch.ts'

export default define(
  'ID ?Parent Name',
  [
    ['1', '', 'Home'],
    ['2', '1', 'Office'],
    ['3', '2', 'Chairs'],
  ],
  (rows) => {
    distinct(rows, (r) => r[0])
    const records = new Map(rows.map((r) => [r[0], r])),
      good: (string | number)[][] = [],
      bad: (string | number)[][] = []
    for (const [key] of rows) {
      const visited = new Set<string>(),
        parts: string[] = []
      let id = key
      while (id && records.has(id) && !visited.has(id) && parts.length < 100) {
        visited.add(id)
        const [, parent, name] = records.get(id)!
        parts.push(name)
        id = parent
      }
      if (id)
        bad.push([key, id, visited.has(id) ? 'CYCLE' : parts.length >= 100 ? 'DEPTH' : 'MISSING'])
      else good.push([key, parts.length - 1, parts.reverse().join(' / ')])
    }
    return [table('Details', 'ID Depth Path', good), table('Exceptions', 'ID Parent Status', bad)]
  },
)
