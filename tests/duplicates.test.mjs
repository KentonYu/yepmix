import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { matchGroups } from '../src/duplicateMatch.js'
import { reviewPlan, mergeReviewed, browse, groupCSV, rowSpecific } from '../src/duplicateReview.js'
import { applyStep, processTables } from '../src/studio.js'

const config = {
  op: 'Review duplicates',
  col: 'Key',
  keys: ['Key'],
  skip: true,
  fold: true,
  mode: 'Merge records',
  destination: 'Most complete',
  algorithm: 'Exact',
  threshold: 80,
  auto: 95,
  fields: {},
  decisions: {},
  omit: [],
}
const table = (...rows) => ({
  head: ['Key', 'Value', 'Date'],
  rows: rows.map(([k, v = '', d = '']) => [k, v, d]),
})
const records = async (blob) => Papa.parse(await blob.text(), { header: true }).data

test('exact grouping honors composite keys, compatibility normalization, whitespace and empty policy', () => {
  const t = table(
    ['A', 'B'],
    [' ａ ', 'b'],
    ['A', 'C'],
    ['', ''],
    ['', ''],
    ['__proto__', 'constructor'],
    ['__proto__', 'constructor'],
  )
  const rules = { ...config, keys: ['Key', 'Value'] }
  const ids = (patch) => matchGroups(t, { ...rules, ...patch }).map((g) => g.ids)
  assert.deepEqual(ids({}), [
    [0, 1],
    [5, 6],
  ])
  assert.deepEqual(ids({ skip: false, fold: false }), [
    [3, 4],
    [5, 6],
  ])
  assert.deepEqual(ids({ omit: [0] }), [[5, 6]])
  assert.throws(() => ids({ keys: [] }))
  assert.throws(() => ids({ keys: ['Key', 'Key'] }))
})
test('maximum spanning links join transitive matches at weakest required edge, with two thresholds', () => {
  const t = table(['ABCDE'], ['ABCDX'], ['ABCDY'], ['ABCYX'], ['z'])
  const o = { ...config, mode: 'Remove duplicates', algorithm: 'Levenshtein' }
  const plan = reviewPlan(t, o)
  assert.deepEqual(plan.items[0].ids, [0, 1, 2, 3])
  assert.equal(plan.items[0].score, 80)
  assert.equal(plan.items[0].edges.length, 3)
  assert.equal(plan.summary.ready, 0)
  assert.throws(() => mergeReviewed(t, o), /No groups/)
  assert.equal(reviewPlan(t, { ...o, threshold: 81 }).summary.groups, 0)
  // Removing the bridge also isolates ABCYX, which differs by two edits from ABCDY.
  assert.deepEqual(
    reviewPlan(t, { ...o, omit: [1] }).items.map((g) => g.ids),
    [[0, 2]],
  )
  assert.equal(mergeReviewed(t, { ...o, decisions: { 0: { confirm: true } } }).rows.length, 2)
  assert.equal(mergeReviewed(t, { ...o, auto: 80 }).rows.length, 2)
  assert.throws(() => reviewPlan(t, { ...o, auto: 79 }), /thresholds/)
  assert.throws(() => reviewPlan(t, { ...o, threshold: 0 }), /thresholds/)
})
test('Jaro-Winkler and composite mean use raw scores and retain matching explanations', () => {
  const t = table(['MARTHA', 'NY'], ['MARHTA', 'NY'])
  const plan = reviewPlan(t, { ...config, algorithm: 'Jaro-Winkler', keys: ['Key', 'Value'] })
  const { score, edges } = plan.items[0]
  assert.ok(Math.abs(edges[0].scores[0] - 96.111111) < 0.001)
  assert.equal(edges[0].scores[1], 100)
  assert.ok(Math.abs(score - 98.055556) < 0.001)
  assert.throws(
    () => reviewPlan(table(['a'.repeat(129)]), { ...config, algorithm: 'Levenshtein' }),
    /fuzzy/,
  )
  assert.throws(
    () =>
      reviewPlan(
        { head: t.head, rows: Array(1501).fill(t.rows[0]) },
        { ...config, algorithm: 'Jaro-Winkler' },
      ),
    /fuzzy/,
  )
})
test('complementary fields fill automatically, unresolved conflicts and skipped groups stay put', async () => {
  const t = table(
    ['a', 'x'],
    ['b', '3'],
    ['a', '', '2025-02-03'],
    ['b', '4'],
    ['c', 'y'],
    ['c', 'y'],
  )
  const o = { ...config, decisions: { 4: { skip: true } } }
  const plan = reviewPlan(t, o)
  assert.deepEqual(plan.summary, {
    groups: 3,
    matched: 6,
    ready: 1,
    review: 1,
    skipped: 1,
    removed: 1,
  })
  assert.deepEqual(browse(t, plan).item.pending, [1])
  assert.equal(browse(t, plan, { query: 'x' }).total, 1)
  assert.equal(browse(t, plan, { status: 'Skipped' }).item.id, 4)
  assert.deepEqual(
    (await records(groupCSV(t, plan))).map((r) => r.Row),
    ['1', '3', '2', '4', '5', '6'],
  )
  const result = applyStep(t, o)
  assert.deepEqual(result.rows, [['a', 'x', '2025-02-03'], t.rows[1], ...t.rows.slice(3)])
  assert.deepEqual(
    (await records(result.lastMerge.log)).map((r) => [
      r.Change,
      r.Row,
      r['Destination row'],
      r['Before · Date'],
      r['After · Date'],
    ]),
    [
      ['Updated', '1', '1', '', '2025-02-03'],
      ['Removed', '3', '1', '2025-02-03', '2025-02-03'],
    ],
  )
  assert.equal(t.rows[0][2], '')
  assert.ok(rowSpecific(o))
})
test('independent field rules choose numeric, time, length, frequency and selected values deterministically', () => {
  const t = table(
    ['a', '15', '2025-01-01'],
    ['a', '2', '2026-02-01'],
    ['a', '2', '2024-01-01'],
    ['a', '100', '2023-04-01'],
  )
  for (const [rule, want] of Object.entries({
    'Combine values': '15 | 2 | 100',
    'Keep selected': '15',
    Highest: '100',
    Lowest: '2',
    Newest: '2',
    Oldest: '100',
    Longest: '100',
    Shortest: '2',
    'Most frequent': '2',
  })) {
    const o = { ...config, dateColumn: 'Date', fields: { Value: rule, Date: 'Keep selected' } }
    const preview = reviewPlan(t, o)
    assert.equal(preview.summary.ready, 1)
    const r = processTables([t], {}, [o])
    assert.deepEqual(r.rows, [['a', want, '2025-01-01']])
    assert.deepEqual(r.rows[0], preview.items[0].result)
    assert.equal(rowSpecific(o), false)
  }
  const decimals = table(['z', '9007199254740992'], ['z', '9007199254740993'])
  assert.equal(
    mergeReviewed(decimals, { ...config, fields: { Value: 'Highest' } }).rows[0][1],
    '9007199254740993',
  )
  assert.equal(
    reviewPlan(table(['z', 'not numeric'], ['z', '6']), { ...config, fields: { Value: 'Highest' } })
      .summary.ready,
    0,
  )
})
test('destination rules, manual picks, exclusion and formula-safe audit', async () => {
  const t = table(['a', '1', '2024-02-01'], ['a', '=X', '2023-01-01'], ['a', '3', '2024-03-01'])
  for (const [destination, want] of [
    ['Keep first', 0],
    ['Keep last', 2],
    ['Most complete', 0],
    ['Newest', 2],
    ['Oldest', 1],
    ['Matching value', 0],
  ]) {
    const p = reviewPlan(t, {
      ...config,
      mode: 'Remove duplicates',
      destination,
      by: 'Date',
      match: '2024-02-01',
    })
    assert.equal(p.items[0].dest, want)
  }
  const invalid = reviewPlan(t, {
    ...config,
    mode: 'Remove duplicates',
    destination: 'Matching value',
    by: 'Date',
    match: 'missing',
  })
  assert.equal(invalid.summary.review, 1)
  const choices = { ...config, decisions: { 0: { dest: 2, picks: { 1: 0, 2: 2 } } }, omit: [1] }
  assert.deepEqual(mergeReviewed(t, choices).rows, [t.rows[1], ['a', '1', '2024-03-01']])
  const output = mergeReviewed(t, { ...config, mode: 'Remove duplicates' })
  assert.equal((await records(output.lastMerge.log))[0]['Before · Value'], "'=X")
  assert.throws(
    () => mergeReviewed(t, { ...config, decisions: { 0: { dest: 8 } } }),
    /Invalid step/,
  )
  assert.throws(
    () => mergeReviewed(t, { ...config, decisions: { 0: { picks: { 1: 8 } } } }),
    /Invalid step/,
  )
})
test('large exact checks use bounded pages and keep all member records searchable', () => {
  const t = table(...Array.from({ length: 1001 }, (_, i) => ['A', String(i)]))
  const p = reviewPlan(t, config)
  const page = browse(t, p, { query: '1000', offset: 1000 })
  assert.equal(page.item.rows.length, 1)
  assert.equal(page.item.rows[0].id, 1000)
  assert.equal(page.summary.review, 1)
  assert.equal(browse(t, p, { query: 'missing' }).total, 0)
})

test('large exact plan previews 50,000 groups locally without materializing the full table in the page', () => {
  const input = {
    head: ['Key', 'Note'],
    rows: Array.from({ length: 100000 }, (_, i) => [String(i % 50000), i < 50000 ? '' : 'note']),
  }
  const p = reviewPlan(input, config)
  assert.deepEqual(p.summary, {
    groups: 50000,
    matched: 100000,
    ready: 50000,
    review: 0,
    skipped: 0,
    removed: 50000,
  })
  const last = browse(input, p, { page: 49999, sort: 'Row order' })
  assert.equal(last.item.id, 49999)
  assert.equal(last.item.rows.length, 2)
  assert.deepEqual(last.item.result, ['49999', 'note'])
  assert.ok(JSON.stringify(last).length < 1024)
})
test('exact keys ignore neither Unicode nor whitespace unless requested and user headers cannot collide with built-ins', () => {
  const t = {
    head: ['Key', '__proto__', 'constructor'],
    rows: [
      ['a', 'aa', 'foo'],
      ['a', 'aaa', 'z'],
    ],
  }
  const fields = JSON.parse('{"__proto__":"Longest","constructor":"Shortest"}')
  assert.deepEqual(mergeReviewed(t, { ...config, fields }).rows, [['a', 'aaa', 'z']])
  assert.equal(reviewPlan(table([' Ａ '], ['a']), { ...config, fold: false }).summary.groups, 0)
  assert.equal(reviewPlan(table([' Ａ '], ['a']), config).summary.groups, 1)
})
test('numeric destination, date errors, and a low-confidence confirmation cannot hide a field conflict', () => {
  const t = table(['a', '-2', '2026-02-29'], ['a', '10', '2026-02-11'])
  const o = { ...config, mode: 'Remove duplicates', by: 'Value' }
  assert.equal(reviewPlan(t, { ...o, destination: 'Highest' }).items[0].dest, 1)
  assert.equal(reviewPlan(t, { ...o, destination: 'Lowest' }).items[0].dest, 0)
  assert.equal(reviewPlan(t, { ...o, destination: 'Newest', by: 'Date' }).summary.review, 1)
  const close = table(['PART-A', '1'], ['PART-B', '2'])
  const item = reviewPlan(close, {
    ...config,
    algorithm: 'Levenshtein',
    decisions: { 0: { confirm: true } },
  }).items[0]
  assert.equal(item.low, false)
  assert.equal(item.status, 'Needs review')
  assert.deepEqual(item.pending, [0, 1])
})
