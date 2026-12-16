import test from 'node:test'
import assert from 'node:assert/strict'
import { matchGroups } from '../src/duplicateMatch.js'
import { reviewPlan, mergeReviewed } from '../src/duplicateReview.js'

const head = ['ID', 'Label', 'Metric']
const rule = (...specs) => ({
  keys: head.slice(0, specs.length),
  algorithm: 'Per column',
  rules: specs.map((spec, j) => ({
    key: head[j],
    ...(typeof spec === 'string' ? { method: spec } : spec),
  })),
  threshold: 80,
  auto: 95,
  fields: {},
  decisions: {},
  mode: 'Remove duplicates',
  destination: 'Keep first',
})
const ids = (values, spec) =>
  matchGroups({ head, rows: values.map((x) => [x]) }, rule(spec)).map((g) => g.ids)
test('smart text and company qualifiers normalize keys only, never a source cell', () => {
  assert.deepEqual(
    ids(['Doe, John', 'Jöhn-Doe', 'John doe 🔥', 'John A. Doe', '😄', '🤖'], 'Smart text'),
    [[0, 1, 2]],
  )
  assert.deepEqual(
    ids(
      [
        'Northwind Group LLC',
        'Northwind',
        'Acme Inc.',
        'Acme',
        'Example Partners Europe',
        'Example',
        'Acme East',
      ],
      'Company name',
    ),
    [
      [0, 1],
      [2, 3],
      [4, 5],
    ],
  )
  assert.deepEqual(ids([' A B ', 'a b', 'A  B'], 'Exact'), [[0, 1]])
  assert.deepEqual(ids([' A B ', 'a b', 'A B'], { method: 'Exact', sensitive: true }), [[0, 2]])
  const table = {
    head,
    rows: [
      ['A', ' ExAmple Group LLC ', '1'],
      ['B', 'Example', '2'],
    ],
  }
  const o = rule('Company name')
  o.keys = ['Label']
  o.rules[0].key = 'Label'
  assert.deepEqual(mergeReviewed(table, o).rows, [['A', ' ExAmple Group LLC ', '1']])
  assert.equal(table.rows.length, 2)
})
test('mail rules distinguish business domains and support display names, aliases and mailto', () => {
  assert.deepEqual(
    ids(
      [
        ' Jane Doe <Jane.Doe+sales@googlemail.com> ',
        'mailto:janedoe%40gmail.com?subject=x',
        'JANE.DOE@gmail.com',
        'jane.doe@example.com',
        'janedoe@example.com',
        'jane.doe+news@Example.com',
        'broken',
        'also broken',
        'mailto:%xx',
        '@host',
      ],
      'Email',
    ),
    [
      [0, 1, 2],
      [3, 5],
    ],
  )
})
test('site rules preserve path case, ports, fragments, registrable and private domains', () => {
  const list = [
    'https://a.example.co.uk/p/?a=2',
    'http://a.example.co.uk/p?a=2',
    'b.example.co.uk/p?a=2',
    'a.example.co.uk/x?a=2',
    'a.example.co.uk/p',
    'other.co.uk',
    'a.example.co.uk:8080',
    'abc.github.io',
    'xyz.github.io',
    'a.example.co.uk/#x',
    'ftp://a.example.co.uk',
    'a.example.co.uk/P?a=2',
  ]
  assert.deepEqual(ids(list, 'URL'), [[0, 1]])
  assert.deepEqual(ids(list, { method: 'URL', domain: true }), [[0, 1, 2]])
  assert.deepEqual(ids(list, { method: 'URL', query: true }), [[0, 1, 4]])
  assert.deepEqual(ids(list, { method: 'URL', path: true }), [[0, 1, 3, 11]])
  assert.deepEqual(ids(list, { method: 'URL', path: true, domain: true, query: true }), [
    [0, 1, 2, 3, 4, 11],
  ])
})
test('typed keys use precise decimals, valid timestamps, phone digits and checkbox semantics', () => {
  assert.deepEqual(
    ids(['10', '010.0', '+10.00', '9007199254740993', '9007199254740992', 'NaN', 'NaN'], 'Number'),
    [[0, 1, 2]],
  )
  assert.deepEqual(
    ids(
      [
        '2025-01-01',
        '2024-12-31T19:00:00-05:00',
        '2025-01-01 00:00',
        '2025-02-29',
        '2025-02-29',
        '2025-01-01T00:00:00.001Z',
      ],
      'Date and time',
    ),
    [[0, 1, 2]],
  )
  assert.deepEqual(
    ids(['(415) 555-0123', '4155550123', '+1 415 555 0123', 'junk', '--', '   '], 'Phone'),
    [[0, 1]],
  )
  assert.deepEqual(
    ids(['', 'false', 'no', 'off', '✓', '1', 'True', 'maybe', 'other'], 'Checkbox'),
    [
      [0, 1, 2, 3],
      [4, 5, 6],
    ],
  )
})
test('intersect semicolon lists on every key, preserving transitive connections and bounded fanout', () => {
  const table = {
    head,
    rows: [
      ['a@x;b@x', '1;2'],
      ['c@x;b+plus@x', '2'],
      ['c@x', '2;3'],
      ['c@x', '4'],
      ['b@x', '3'],
      ['a@x,b@x', '1'],
      [';', '2'],
    ],
  }
  const o = rule({ method: 'Email', list: true }, { method: 'Exact', list: true })
  assert.deepEqual(
    matchGroups(table, o).map((g) => g.ids),
    [[0, 1, 2]],
  )
  assert.deepEqual(matchGroups(table, { ...o, omit: [1] }), [])
  const many = Array.from({ length: 100 }, (_, i) => String(i)).join(';')
  const list = { method: 'Exact', list: true }
  assert.throws(
    () => matchGroups({ head, rows: [[many, many, many]] }, rule(list, list, list)),
    /Too many/,
  )
  assert.throws(() => ids(['1;'.repeat(129)], list), /Too many/)
  assert.deepEqual(ids(['A;B', 'b;C', 'c;A'], list), [[0, 1, 2]])
})
test('phonetic primary and secondary matches wait for confirmation, never compare empty codes', () => {
  const table = {
    head,
    rows: [['Filip'], ['Philippe'], ['Smith'], ['Schmidt'], ['李'], ['王'], ['123'], ['456']],
  }
  const o = rule('Double Metaphone')
  const plan = reviewPlan(table, o)
  assert.deepEqual(
    plan.items.map((g) => [g.ids, g.score, g.low]),
    [
      [[0, 1], 80, true],
      [[2, 3], 80, true],
    ],
  )
  assert.equal(plan.summary.ready, 0)
  assert.deepEqual(ids(['Filip LLC', 'Philippe'], { method: 'Double Metaphone', company: true }), [
    [0, 1],
  ])
})
test('mixed methods use field scores, empty value rules and thresholds without matching invalid keys', () => {
  const o = rule(
    { method: 'Email', list: true, empty: true },
    { method: 'Smart text', empty: true },
  )
  const table = {
    head,
    rows: [
      ['John@example.com;x@y', 'John Doe'],
      ['john+sales@example.com', ''],
      ['', ''],
      ['', ''],
      ['not-mail', 'John Doe'],
    ],
  }
  const plan = reviewPlan(table, o)
  assert.equal(plan.summary.groups, 1)
  assert.deepEqual(plan.items[0].edges[0].scores, [100, 75])
  assert.equal(plan.items[0].score, 87.5)
  assert.deepEqual(matchGroups(table, { ...o, threshold: 88 }), [])
  const pairs = {
    head,
    rows: [
      ['X', 'Alpha LLC', '1'],
      ['x', 'Alphi', '1.00'],
    ],
  }
  const options = rule('Exact', { method: 'Levenshtein', company: true }, 'Number')
  assert.deepEqual(matchGroups(pairs, options)[0].edges[0].scores, [100, 80, 100])
  assert.equal(
    matchGroups(pairs, { ...rule('Exact', 'Exact', 'Number'), partial: true, threshold: 60 })[0]
      .score,
    200 / 3,
  )
})
test('reject unsupported, reordered or malformed rules and keep exact matches scalable', () => {
  const table = { head, rows: [['X'], ['x']] }
  for (const r of [
    { key: 'Metric', method: 'Email' },
    { method: 'Unknown' },
    { method: 'Email', list: 1 },
    { method: 'Number', list: true },
  ])
    assert.throws(() => matchGroups(table, rule(r)), /Invalid step/)
  assert.throws(() => matchGroups(table, { ...rule('URL'), rules: [] }), /Invalid step/)
  assert.deepEqual(
    ids(
      Array.from({ length: 10000 }, (_, i) =>
        i === 9999 ? 'abc+sales@example.com' : i === 0 ? 'abc@example.com' : i + '@example.com',
      ),
      'Email',
    ),
    [[0, 9999]],
  )
})
test('distance cutoffs gate each link independently before combined review and automatic thresholds', () => {
  const pairs = {
    head,
    rows: [
      ['A', 'Alpha', '1'],
      ['A', 'Alphi', '1'],
    ],
  }
  const opts = (minimum) => rule('Exact', { method: 'Levenshtein', minimum }, 'Number')
  assert.equal(matchGroups(pairs, opts('80')).length, 1)
  assert.equal(matchGroups(pairs, opts(81)).length, 0)
  assert.equal(matchGroups(pairs, { ...opts(80), threshold: 94 }).length, 0)
  assert.equal(reviewPlan(pairs, opts(80)).items[0].low, true)
  assert.equal(reviewPlan(pairs, { ...opts(80), auto: 90 }).items[0].low, false)
  assert.equal(
    matchGroups(pairs, rule('Exact', { method: 'Jaro-Winkler', minimum: 100 }, 'Number')).length,
    0,
  )
  assert.equal(
    matchGroups(pairs, rule('Exact', { method: 'Jaro-Winkler', minimum: 90 }, 'Number')).length,
    1,
  )
  for (const n of [null, {}, false, 49, 101, 70.5, '60.3', '', NaN])
    assert.throws(() => matchGroups(pairs, opts(n)))
  assert.throws(() => matchGroups(pairs, rule({ method: 'Exact', minimum: 90 })))
})
