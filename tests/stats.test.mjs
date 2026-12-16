import test from 'node:test'
import assert from 'node:assert/strict'
import { columnStats } from '../src/columnStats.js'

const head = ['Tags', 'Cash']
const table = {
  head,
  types: [null, 'Number'],
  rows: [
    [' A ;B;A ', '0.1'],
    ['a; C', '0.2'],
    ['  ', '0'],
    ['b', 'oops'],
  ],
}
const all = [0, 1, 2, 3]
test('Counts tokens, repeated occurrences, whitespace and separate empty bucket in the active scope', () => {
  const result = columnStats(table, all, { col: 'Tags', separator: ';', sensitive: false })
  assert.deepEqual(result.items, [
    ['a', 3],
    ['b', 2],
    ['c', 1],
    ['', 1],
  ])
  assert.equal(result.stats.Filled, 3)
  assert.equal(result.stats.Empty, 1)
  assert.deepEqual(columnStats(table, [1, 2], { col: 'Tags' }).items, [
    ['a; C', 1],
    ['', 1],
  ])
  assert.deepEqual(columnStats(table, [1, 2], { col: 'Tags', ids: [1], separator: ';' }).items, [
    ['a', 1],
    ['C', 1],
  ])
  assert.throws(() => columnStats(table, all, { col: 'Tags', ids: [4] }))
})
test('Numeric aggregates include zero, avoid floating point noise and skip invalid values', () => {
  const { stats } = columnStats(table, all, { col: 'Cash' })
  assert.deepEqual(stats, {
    Filled: 4,
    Empty: 0,
    Distinct: 4,
    Numbers: 3,
    Sum: '0.3',
    Average: '0.1',
    Min: '0',
    Max: '0.2',
  })
  assert.equal(columnStats(table, [0, 1], { col: 'Cash' }).stats.Average, '0.15')
  assert.equal(columnStats(table, [2], { col: 'Cash' }).stats.Min, '0')
})
test('Word counts and characters follow the documented UTF-16 and punctuation examples', () => {
  const rows = [' A B ', 'A\nB', '😀', '👩‍💻'].map((s) => [s])
  assert.equal(columnStats({ head, rows }, all, { col: 'Tags' }).stats.Characters, 12)
  assert.equal(
    columnStats(
      {
        head,
        rows: [
          ['My phone number is 04 38 58 19 38.'],
          ['Quel est ton nom ?'],
          ['rule-breaking'],
          ['!!!'],
        ],
      },
      all,
      { col: 'Tags' },
    ).stats.Words,
    15,
  )
})
test('The list cap does not truncate distinct count or lose the most frequent terms', () => {
  const rows = Array.from({ length: 10001 }, (_, i) => [String(i)])
  rows.push(['10000'])
  const result = columnStats(
    { head, rows },
    rows.map((_, i) => i),
    { col: 'Tags' },
  )
  assert.equal(result.stats.Distinct, 10001)
  assert.equal(result.items.length, 10000)
  assert.deepEqual(result.items[0], ['10000', 2])
})
test('IDs and padded codes stay textual unless explicitly typed as numbers', () => {
  const rows = [
    ['001', '3'],
    ['002', '5'],
  ]
  const t = { head: ['Reference', 'Order ID'], rows }
  for (const col of t.head) assert.equal(columnStats(t, [0, 1], { col }).stats.Sum, undefined)
  assert.equal(
    columnStats({ ...t, types: ['Number'] }, [0, 1], { col: 'Reference' }).stats.Sum,
    '3',
  )
})
