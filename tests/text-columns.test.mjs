import test from 'node:test'
import assert from 'node:assert/strict'
import { applyStep } from '../src/studio.js'
import { editTable } from '../src/bulkEdit.js'

const t = {
  head: ['Name', 'Middle', 'Surname', 'Old'],
  rows: [
    [' Ada ', '', 'Lovelace', 'saved'],
    ['a', 'a', 'b', 'original'],
    ['x', '  ', 'y', 'saved'],
  ],
}
const join = {
  textPlan: true,
  op: 'Join columns',
  col: 'Name',
  sources: ['Name', 'Surname', 'Middle'],
  separator: '|',
  dedupe: true,
}
test('Merging text preserves source whitespace and order, skips blanks and respects query scope', () => {
  const original = structuredClone(t)
  const out = applyStep(t, { ...join, scope: { query: 'saved' } })
  assert.deepEqual(
    out.rows.map((r) => r.at(-1)),
    [' Ada |Lovelace', '', 'x|y'],
  )
  assert.equal(applyStep(t, join).rows[1].at(-1), 'a|b')
  assert.equal(applyStep(t, { ...join, dedupe: false }).rows[1].at(-1), 'a|b|a')
  assert.throws(() => applyStep(t, { ...join, sources: ['Name', 'Name'] }))
  assert.throws(() =>
    applyStep(t, { ...join, targets: [{ key: '1', mode: 'existing', name: 'Old' }] }),
  )
  assert.deepEqual(t, original)
  assert.equal(
    applyStep(t, { op: 'Join columns', col: 'Name', second: 'Middle', value: '|' }).rows[0].at(-1),
    ' Ada |',
  )
})
const tags = {
  textPlan: true,
  op: 'Split into columns',
  col: 'Tags',
  separators: ['|', '||', ','],
  distinct: true,
}
const input = {
  head: ['Tags', 'Current'],
  rows: [
    [' x ||y,x', 'old'],
    ['y|z', 'saved'],
    ['', 'other'],
  ],
}
test('Analyze distinct terms across the full scope and keep mapped columns stable across differently ordered rows', () => {
  const plan = editTable(input, tags, true)
  assert.deepEqual(
    plan.fields.map((f) => [f.key, f.count]),
    [
      ['x', 1],
      ['y', 2],
      ['z', 1],
    ],
  )
  assert.deepEqual(plan.distribution, [
    [0, 1],
    [2, 2],
  ])
  const step = {
    ...tags,
    targets: [
      { key: 'x', mode: 'existing', name: 'Current' },
      { key: 'y', mode: 'skip' },
      { key: 'z', mode: 'new', name: 'Last' },
    ],
  }
  const out = applyStep({ ...input, rows: input.rows.toReversed() }, step)
  assert.deepEqual(out.head, ['Tags', 'Current', 'Last'])
  assert.deepEqual(
    out.rows.map((r) => r.slice(1)),
    [
      ['other', ''],
      ['saved', 'z'],
      ['x', ''],
    ],
  )
  assert.throws(() => applyStep({ ...input, rows: [['x,z,b', '']] }, step))
  assert.throws(() => applyStep(input, { ...tags, separators: [''] }))
  assert.throws(() =>
    applyStep(input, { ...tags, targets: [{ mode: 'new', key: 'x', name: 'A' }] }),
  )
  const late = Array(4500)
    .fill(['x', ''])
    .concat([['late', '']])
  assert.equal(editTable({ ...input, rows: late }, tags, true).fields.at(-1).key, 'late')
})
test('Positional split retains missing positions and leaves unselected records blank', () => {
  const out = applyStep(
    {
      ...input,
      rows: [
        ['a||,b', '1'],
        ['z', '2'],
      ],
    },
    { ...tags, distinct: false, scope: { ids: [0] } },
  )
  assert.deepEqual(
    out.rows.map((r) => r.slice(2)),
    [
      ['a', '', 'b'],
      ['', '', ''],
    ],
  )
  assert.throws(() =>
    applyStep(
      { ...input, rows: [[Array.from({ length: 100 }, (_, i) => i).join(','), '1']] },
      tags,
    ),
  )
})
const extract = { textPlan: true, op: 'Extract data', col: 'Text' }
const value = (kind, s) =>
  applyStep({ head: ['Text'], rows: [[s]] }, { ...extract, extract: kind }).rows[0][1]
test('Extract handles multilingual tags and mentions without matching email usernames', () => {
  assert.equal(value('Mentions', 'a@x.net and @zoë @你好'), '@zoë,@你好')
  assert.equal(value('Hashtags', '#東京. #B2B #café'), '#東京,#B2B,#café')
  assert.equal(
    value('Extract emails', 'Call a@example.net and joe+2@test.org.'),
    'a@example.net,joe+2@test.org',
  )
  assert.equal(
    value('Extract links', 'FTP ftp://docs.example.com, www.site.org https://example.com/help.'),
    'ftp://docs.example.com,https://example.com/help',
  )
  assert.equal(value('Email domain', 'A@Sales.Example.co.uk'), 'sales.example.co.uk')
  assert.equal(value('Website domain', 'https://portal.example.co.uk/path'), 'example.co.uk')
  assert.equal(value('Website domain', 'See https://portal.example.co.uk/path'), '')
})
test('An empty extraction does not erase the target or bypass uniqueness', () => {
  const input = {
    head: ['Text', 'Stored'],
    rows: [
      ['no matches', 'keep'],
      ['#new', 'old'],
    ],
  }
  const step = {
    ...extract,
    extract: 'Hashtags',
    targets: [{ key: '1', name: 'Stored', mode: 'existing' }],
  }
  assert.deepEqual(
    applyStep(input, step).rows.map((r) => r[1]),
    ['keep', '#new'],
  )
  assert.throws(() =>
    applyStep(
      {
        ...input,
        properties: [null, { unique: true }],
        rows: [
          ['#new', 'before'],
          ['#new', 'other'],
        ],
      },
      step,
    ),
  )
  assert.throws(() => applyStep(input, { ...step, extract: 'constructor' }))
  assert.throws(() =>
    applyStep(input, { ...step, targets: [{ key: '1', name: 'Text', mode: 'existing' }] }),
  )
})
