import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { crossPlan, crossCSV, crossView } from '../src/crossMatch.js'
import { mapping, suggestion } from '../src/crossSettings.js'

const table = (name, head, ...rows) => ({ name, head, rows })
const tables = [
  table(
    'new.csv',
    ['Work Email', 'Name', 'Group'],
    ['Jane.Doe+new@googlemail.com', 'Jane', 'x'],
    ['a@other.co', 'Name A', 'y'],
    ['a@other.co', 'Name B', 'z'],
    ['', 'blank', ''],
  ),
  table(
    'crm.csv',
    ['Full Name', 'Email Address'],
    ['Jane D', 'janedoe@gmail.com'],
    ['=danger', 'jane.doe@gmail.com'],
    ['S', 's@other.co'],
  ),
  table('crm.csv', ['Email', 'City'], ['s@other.co', 'Paris'], ['u@other.co', 'Madrid']),
]
function setup(files = tables, method = 'Email') {
  const key = files[0].head[0]
  return { ...mapping(files, [key]), rules: [{ key, method }] }
}
async function report(p, f, kind, state = {}) {
  const blob = crossCSV(p, state, f, kind)
  const text = await blob.text()
  const parsed = Papa.parse(text, { header: true, delimiter: ',' })
  assert.deepEqual(parsed.errors, [])
  return parsed.data
}
test('suggest unambiguous keys and reject missing or duplicated mappings', () => {
  const s = setup()
  assert.deepEqual(s.maps, [['Work Email'], ['Email Address'], ['Email']])
  assert.equal(suggestion('Email', ['Work Email', 'Personal Email']), '')
  assert.equal(suggestion('URL', ['Company Website']), 'Company Website')
  assert.equal(suggestion('Client ID', ['Client_ID']), 'Client_ID')
  const extended = mapping(tables, ['Work Email', 'Name'], s)
  assert.equal(extended.rules[0].method, 'Email')
  assert.throws(() => crossPlan(tables, extended), /Check columns/)
  extended.maps[1][1] = 'Email Address'
  extended.maps[2][1] = 'City'
  assert.throws(() => crossPlan(tables, extended), /Check columns/)
  extended.maps[1][1] = 'Full Name'
  assert.equal(crossView(crossPlan(tables, extended)).total, 0)
})
test('internal duplicates are unmatched, group identifiers remain distinct with repeated filenames', async () => {
  const p = crossPlan(tables, setup())
  const v = crossView(p)
  assert.equal(v.total, 2)
  assert.equal(v.rows, 5)
  assert.deepEqual(v.files[0], {
    matched: 1,
    review: 0,
    unmatched: 3,
    pairs: 2,
    clean: 4,
    changes: 0,
  })
  assert.deepEqual(v.files[1], {
    matched: 3,
    review: 0,
    unmatched: 0,
    pairs: 3,
    clean: 3,
    changes: 0,
  })
  assert.equal(crossView(p, { query: 'Paris' }).item.id, 6)
  assert.equal(crossView(p, { query: 'missing' }).visible, 0)
  const [matched] = await report(p, 0, 'matched')
  assert.equal(matched['Group'], 'x')
  assert.equal(matched['Group 2'], '1')
  assert.equal(matched['Match count'], '2')
  assert.equal(matched['Matched Row'], '1')
  const details = await report(p, 0, 'details')
  assert.equal(details.length, 5)
  assert.equal(details[2]['2 · crm.csv · Full Name'], "'=danger")
  assert.equal(details[4]['3 · crm.csv · City'], 'Paris')
  const pairs = await report(p, 1, 'pairs')
  assert.deepEqual(
    pairs.map((r) => r['Matched File ID']),
    ['1', '1', '3'],
  )
  const unmatched = await report(p, 0, 'unmatched')
  assert.deepEqual(
    unmatched.map((r) => r.Name),
    ['Name A', 'Name B', 'blank'],
  )
  assert.deepEqual(Object.keys(unmatched[0]), tables[0].head)
})
test('only ready groups containing the target may be suppressed, with separate per-file history', async () => {
  const p = crossPlan(tables, setup())
  const state = { mode: 'keep', target: 0 }
  assert.equal(crossView(p, state).removed, 2)
  assert.deepEqual(
    (await report(p, 1, 'clean', state)).map((r) => r['Full Name']),
    ['S'],
  )
  assert.deepEqual(
    (await report(p, 1, 'changes', state)).map((r) => r['Before · Full Name']),
    ['Jane D', "'=danger"],
  )
  assert.equal((await report(p, 2, 'clean', state)).length, 2)
  assert.equal(crossView(p, { mode: 'remove', target: 0 }).removed, 1)
  assert.equal(crossView(p, { mode: 'remove', target: 1 }).removed, 3)
  assert.equal(crossView(p, { ...state, choices: { 0: { type: 'skip' } } }).removed, 0)
  assert.equal(crossView(p, { mode: 'manual' }).removed, 0)
  assert.deepEqual(tables[1].rows[1], ['=danger', 'jane.doe@gmail.com'])
})
test('manual merge overrides automatic handling, and cannot move data outside its group', async () => {
  const p = crossPlan(tables, setup())
  const choice = { type: 'merge', dest: 4, values: ['Jane', 'janedoe@gmail.com'] }
  const state = { mode: 'keep', target: 0, choices: { 0: choice } }
  const view = crossView(p, state)
  assert.equal(view.updated, 1)
  assert.equal(view.removed, 2)
  assert.equal((await report(p, 1, 'clean', state))[0]['Full Name'], 'Jane')
  const [update, removed] = await report(p, 1, 'changes', state)
  assert.equal(update.Change, 'Updated')
  assert.equal(update['Before · Full Name'], 'Jane D')
  assert.equal(update['After · Full Name'], 'Jane')
  assert.equal(removed.Change, 'Removed')
  assert.equal((await report(p, 0, 'changes', state)).length, 1)
  assert.throws(() => crossView(p, { choices: { 0: { ...choice, dest: 6 } } }), /Invalid step/)
})
test('pair reports use direct scores across transitive fuzzy groups and keep review records separate', async () => {
  const files = [table('a', ['Key'], ['ABCDE']), table('b', ['Key'], ['ABCXY'], ['ABCDY'])]
  const opts = setup(files, 'Levenshtein')
  const plan = crossPlan(files, opts)
  const state = { mode: 'remove', target: 0 }
  assert.equal(crossView(plan, state).removed, 0)
  assert.deepEqual(
    (await report(plan, 0, 'pairs')).map((r) => r['Pair similarity (%)']),
    ['60.00', '80.00'],
  )
  const [r] = await report(plan, 0, 'review')
  assert.equal(r['Best match (%)'], '80.00')
  assert.equal(r['Matched Row'], '2')
  assert.equal(r['Group similarity (%)'], '80.00')
  assert.equal((await report(plan, 0, 'unmatched')).length, 0)
  assert.equal(crossView(plan, { ...state, choices: { 0: { type: 'confirm' } } }).removed, 1)
  assert.equal(crossView(crossPlan(files, { ...opts, omit: [2] })).total, 0)
})
test('list pairs without direct overlap can belong to a group but have zero direct score', async () => {
  const files = [table('a', ['Key'], ['A']), table('b', ['Key'], ['B'], ['A;B'])]
  const step = setup(files, 'Exact')
  step.rules[0].list = true
  const plan = crossPlan(files, step)
  assert.deepEqual(
    (await report(plan, 0, 'pairs')).map((r) => r['Pair similarity (%)']),
    ['0.00', '100.00'],
  )
  assert.equal((await report(plan, 0, 'matched'))[0]['Matched Row'], '2')
})
test('large one-to-many checks page locally, count all pairs and bound generated crosswalks', async () => {
  const f = { head: ['Key'], rows: Array(50000).fill(['id']), name: 'same.csv' }
  const plan = crossPlan([f, f], setup([f, f], 'Exact'))
  const view = crossView(plan, { offset: 99992, mode: 'remove', target: 1 })
  assert.equal(view.files[0].pairs, 2500000000)
  assert.equal(view.item.rows.at(-1).number, 50000)
  assert.equal(view.removed, 50000)
  assert.throws(() => crossCSV(plan, {}, 0, 'pairs'), /Too many pairs/)
  assert.throws(() => crossPlan([f, f, f], setup([f, f, f], 'Exact')), /100,000/)
})
test('per-column minimum applies across files and reports retain actual transitive pair scores', async () => {
  const files = [table('a', ['Key'], ['ABCDE']), table('b', ['Key'], ['ABCXY'], ['ABCDY'])]
  const opts = setup(files, 'Levenshtein')
  opts.rules[0].minimum = '80'
  const plan = crossPlan(files, opts)
  const pairs = await report(plan, 0, 'pairs')
  assert.deepEqual(
    pairs.map((r) => r['Pair similarity (%)']),
    ['60.00', '80.00'],
  )
  assert.match(pairs[0]['Match reason'], /minimum 80%/)
  opts.rules[0].minimum = '81'
  assert.equal(crossView(crossPlan(files, opts), {}).total, 0)
})
