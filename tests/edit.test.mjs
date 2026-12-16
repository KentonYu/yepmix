import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowIds } from '../src/filterRows.js'
import { editTable } from '../src/bulkEdit.js'
import { applyStep, processTables } from '../src/studio.js'
const leads = {
  head: ['ID', 'Country', 'Role'],
  rows: [
    ['L1', 'France', 'Founder'],
    ['L2', 'Germany', 'CEO'],
    ['L3', 'France', 'Analyst'],
    ['L4', 'USA', 'Founder'],
  ],
}
const rule = (col, test, value = '', opts = {}) => ({ col, test, value, ...opts })
const scope = (...rules) => ({ filter: { mode: 'AND', groups: [{ mode: 'AND', rules }] } })
const simple = (...values) => ({ head: ['Key'], rows: values.map((x) => [x]) })
const bulk = (action, value = '', other = {}) => ({
  op: 'Bulk edit',
  action,
  col: 'Key',
  value,
  ...other,
})
const find = (value, other = '', extra = {}) => ({
  op: 'Find and replace',
  columns: ['Key'],
  col: 'Key',
  value,
  other,
  ...extra,
})
const edited = (values, step) => applyStep(simple(...values), step).rows.flat()
test('AND across OR groups reproduces country and role example, further limited by global search', () => {
  const countries = {
    mode: 'OR',
    rules: ['FRANCE', 'Germany'].map((v) => rule('Country', 'Equals', v)),
  }
  const jobs = { mode: 'OR', rules: ['Founder', 'CEO'].map((v) => rule('Role', 'Equals', v)) }
  const filter = { mode: 'AND', groups: [countries, jobs] }
  assert.deepEqual(rowIds(leads, { filter }), [0, 1])
  assert.deepEqual(rowIds(leads, { filter, query: 'GERMANY' }), [1])
  assert.deepEqual(rowIds(leads, { filter, ids: [2, 0] }), [0, 2])
  assert.deepEqual(rowIds(leads, { filter: { ...filter, mode: 'OR' } }), [0, 1, 2, 3])
  assert.deepEqual(
    applyStep(leads, { op: 'Filter', col: 'Country', scope: { filter } }).rows,
    leads.rows.slice(0, 2),
  )
  assert.throws(() => rowIds(leads, { ids: [2, 2] }))
  assert.throws(() => rowIds(leads, { ids: [] }))
  assert.throws(() => rowIds(leads, { filter: { mode: 'AND', groups: [] } }))
  assert.throws(() => rowIds(leads, scope(rule('bad', 'Contains', 'X'))))
})
test('list, substring, blank, case and regular-expression filters', () => {
  const table = simple('JOHN', 'john ', 'John Doe', '   ', 'Q2', 'hello@x.io')
  const ids = (test, value, opts) => rowIds(table, scope(rule('Key', test, value, opts)))
  assert.deepEqual(ids('Equals', 'John'), [0])
  assert.deepEqual(ids('Equals', 'John', { fold: false }), [])
  assert.deepEqual(ids('Not equal', 'John'), [1, 2, 3, 4, 5])
  assert.deepEqual(ids('Contains any', ' doe, q2 '), [2, 4])
  assert.deepEqual(ids('Contains none', 'John, hello'), [3, 4])
  assert.deepEqual(ids('Does not contain', 'o'), [3, 4])
  assert.deepEqual(ids('Starts with', 'john'), [0, 1, 2])
  assert.deepEqual(ids('Ends with', 'hn'), [0])
  assert.deepEqual(ids('In list', 'john, Q2'), [0, 4])
  assert.deepEqual(ids('Not in list', 'john, Q2'), [1, 2, 3, 5])
  assert.deepEqual(ids('Is empty'), [3])
  assert.deepEqual(ids('Is not empty'), [0, 1, 2, 4, 5])
  assert.deepEqual(ids('Invalid email'), [0, 1, 2, 3, 4])
  assert.deepEqual(ids('Regular expression', '^q\\d$'), [4])
  assert.deepEqual(
    ids('Regular expression', '^(?![^\\s@]+@[^\\s@]+\\.[^\\s@]+$)[\\s\\S]*$'),
    [0, 1, 2, 3, 4],
  )
  assert.throws(() => ids('Regular expression', '['), /regular expression/)
  assert.throws(() => ids('Contains any', ', ,'))
})
test('numeric equality is exact and blank, invalid and zero remain distinct', () => {
  const t = simple('0', '', 'N/A', '001.00', '-1', '9007199254740993')
  const ids = (test, value) => rowIds(t, scope(rule('Key', test, value)))
  assert.deepEqual(ids('Number equals', '1'), [3])
  assert.deepEqual(ids('Number differs', '0'), [3, 4, 5])
  assert.deepEqual(ids('Greater than', '9007199254740992'), [5])
  assert.deepEqual(ids('Less than', '1'), [0, 4])
  assert.deepEqual(ids('At least', '0'), [0, 3, 5])
  assert.deepEqual(ids('At most', '0'), [0, 4])
  assert.throws(() => ids('At most', 'bad'))
})
test('UTC relative cutoff clips at month end and keeps time of day, with strict boundaries', () => {
  const t = simple(
    '2024-02-29T11:30Z',
    '2024-02-29T13:00+01:00',
    '2024-02-29T12:01Z',
    '2024-03-31',
    'bad',
    '2025-03-01',
  )
  const ids = (test, value, opts, asOf = '2024-03-31T12:00Z') =>
    rowIds(t, { ...scope(rule('Key', test, value, opts)), asOf: Date.parse(asOf) })
  assert.deepEqual(ids('After relative', '1', { direction: 'Last', unit: 'Months' }), [2, 3, 5])
  assert.deepEqual(
    ids('Before relative', '1', { direction: 'Next', unit: 'Years' }, '2024-02-29T12:00Z'),
    [0, 1, 2, 3],
  )
  assert.deepEqual(ids('Before', '2024-02-29T12:00Z'), [0])
  assert.deepEqual(ids('After', '2024-03-31'), [5])
  assert.deepEqual(
    ids('After relative', '2', { direction: 'Last', unit: 'Hours' }, '2024-02-29T14:00Z'),
    [2, 3, 5],
  )
  assert.throws(() => ids('After', '2024-02-30'))
})
test('scoped templates use original values, preview without mutation and replay by rule', () => {
  const o = bulk('Set value', '{{ID}} / {{Role}}', {
    col: 'Role',
    scope: scope(rule('Country', 'Equals', 'France')),
  })
  const before = structuredClone(leads)
  const p = editTable(leads, o, true)
  assert.equal(p.scope, 2)
  assert.equal(p.changed, 2)
  assert.equal(p.examples[1].after, 'L3 / Analyst')
  assert.equal(processTables([leads], {}, [o]).rows[2][2], 'L3 / Analyst')
  assert.deepEqual(leads, before)
  assert.throws(() => edited(['hello'], bulk('Set value', '{{Missing}}')))
  assert.deepEqual(edited(['a', 'b'], bulk('Clear value', '', { scope: { ids: [1] } })), ['a', ''])
  assert.deepEqual(edited(['a', 'b'], bulk('Add prefix', '+ ')), ['+ a', '+ b'])
  assert.deepEqual(edited(['a', 'b'], bulk('Add suffix', '!')), ['a!', 'b!'])
})
test('arithmetic uses precise decimals, defined rounding, skipped inputs and operand order', () => {
  const math = (math, value, extra = {}) =>
    bulk('Math operation', value, { math, places: '2', ...extra })
  assert.deepEqual(edited(['0.1', '1.2'], math('Add', '0.2')), ['0.3', '1.4'])
  assert.deepEqual(edited(['0', '-1'], math('Subtract', '3')), ['-3', '-4'])
  assert.deepEqual(edited(['20', '4.2'], math('Multiply', '1.1')), ['22', '4.62'])
  assert.deepEqual(edited(['2.01', '-2.01'], math('Divide', '2')), ['1.01', '-1.01'])
  const op = math('Divide', '10', { reverse: true })
  assert.deepEqual(edited(['3', '0', '', 'no'], op), ['3.33', '0', '', 'no'])
  assert.equal(editTable(simple('3', '0', '', 'no'), op, true).skipped, 3)
  assert.throws(() => edited(['1'], math('Divide', '0')))
  assert.throws(() => edited(['1'], math('Divide', '10', { places: '31' })))
})
test('Unicode truncation, punctuation, whitespace and case modes', () => {
  assert.deepEqual(
    edited(
      ['NorthlineConsulting', 'North sea', 'ab'],
      bulk('Truncate', '8', { word: true, dots: true }),
    ),
    ['...', 'North...', 'ab'],
  )
  assert.deepEqual(edited(['😊abc'], bulk('Truncate', '2')), ['😊a'])
  assert.deepEqual(edited(['France (2022)', 'John 🚀!'], bulk('Remove symbols')), [
    'France 2022',
    'John',
  ])
  assert.deepEqual(edited(['a@x.com 🙏'], bulk('Remove symbols', '', { punctuation: true })), [
    'a@x.com',
  ])
  assert.deepEqual(edited([' A\t B \r\n\n C\u00a0 D '], bulk('Clean spaces')), ['A B\nC D'])
  assert.deepEqual(edited([' A B\nC '], bulk('Clean spaces', '', { allSpaces: true })), ['ABC'])
  const change = (casing) => edited(['hI jO'], bulk('Change case', '', { casing }))[0]
  assert.equal(change('Reverse case'), 'Hi Jo')
  assert.equal(change('Capitalize first'), 'Hi jo')
  assert.equal(change('Title case'), 'Hi Jo')
  assert.equal(change('Lowercase'), 'hi jo')
  assert.equal(change('Uppercase'), 'HI JO')
})
test('HTML to text preserves lists, entities and line breaks without interpreting active content', () => {
  const html =
    '<p>One &amp; two<br>Three</p><script>alert(1)</script><style>.x{}</style><ul><li>Alpha</li><li>Beta&nbsp; gamma</li></ul><img src="https://invalid.example">'
  assert.deepEqual(edited([html], bulk('HTML to text')), [
    'One & two\nThree\n- Alpha\n- Beta gamma',
  ])
})
test('literal mode preserves replacement dollars and Unicode surrounding the original match', () => {
  assert.deepEqual(edited(['red AND blue', 'Land and Andor'], find('and', '&', { whole: true })), [
    'red & blue',
    'Land & Andor',
  ])
  assert.deepEqual(edited(['A.a', 'a.a'], find('a.', '$1', { sensitive: true })), ['A.a', '$1a'])
  assert.deepEqual(
    edited(
      ['✨Ile de Ré!', '😀Ile de Re\u0301!', 'Ile de Revue'],
      find('île de ré', 'Île', { accent: true, whole: true }),
    ),
    ['✨Île!', '😀Île!', 'Ile de Revue'],
  )
})
test('regex supports captures, removal, lookbehind and zero-width matches', () => {
  const regex = (value, other) => find(value, other, { regex: true })
  assert.deepEqual(
    edited(
      ['john+news@x.org', 'foo@x.org'],
      regex('^(?<first>[^@\\s+]+)\\+[^@\\s]*(?<last>@[^@\\s]+)$', '$<first>$<last>'),
    ),
    ['john@x.org', 'foo@x.org'],
  )
  assert.deepEqual(edited(['x.com/?p=1#here', 'x#here?p=1'], regex('^([^?#]*)\\?[^#]*', '$1')), [
    'x.com/#here',
    'x#here?p=1',
  ])
  assert.deepEqual(edited(['street(s) (s)'], regex('(?<!\\w)\\(s\\)(?!\\w)', '')), ['street(s) '])
  assert.deepEqual(edited(['abc'], regex('^|$', '-')), ['-abc-'])
  assert.throws(() => edited(['abc'], regex('(', '-')))
  assert.throws(() => edited(['a'.repeat(50000)], regex('a', 'x'.repeat(1000))), /Output too large/)
})
test('all-column replacements count occurrences, distinct rows, per-property totals and cap samples', () => {
  const t = { head: ['a', 'b'], rows: Array(12).fill(['a a', 'A']) }
  const opt = find('a', 'x', { col: 'a', columns: t.head })
  const stats = editTable(t, opt, true)
  assert.deepEqual(stats.counts, [24, 12])
  assert.equal(stats.matched, 12)
  assert.equal(stats.hits, 36)
  assert.equal(stats.examples.length, 20)
  assert.equal(stats.examples.at(-1).row, 10)
  assert.deepEqual(applyStep(t, opt).rows[0], ['x x', 'x'])
  assert.equal(editTable(t, { ...opt, scope: { ids: [0, 2] } }, true).hits, 6)
  assert.throws(() => applyStep(t, { ...opt, columns: [] }))
  assert.deepEqual(
    applyStep(t, { op: 'Find and replace', col: 'a', value: 'a', other: '$1' }).rows[0],
    ['$1 $1', 'A'],
  )
})
test('view sorting is stable, leaves blanks last and respects a filtered export', () => {
  const t = simple('10', '02', '', '2.0', '9', '9007199254740993', '9007199254740992')
  const order = { col: 'Key', desc: false }
  assert.deepEqual(rowIds(t, { order }), [1, 3, 4, 0, 6, 5, 2])
  assert.deepEqual(rowIds(t, { order: { ...order, desc: true } }), [5, 6, 0, 4, 1, 3, 2])
  assert.deepEqual(rowIds(t, { order, ...scope(rule('Key', 'At most', '10')) }), [1, 3, 4, 0])
  assert.deepEqual(rowIds(t), [0, 1, 2, 3, 4, 5, 6])
})
test('100k row view can be previewed, selected in full and edited by predicate without rewriting other rows', () => {
  const t = { head: ['Key'], rows: Array.from({ length: 100000 }, (_, id) => [String(id)]) }
  const o = bulk('Add prefix', 'n-', { scope: scope(rule('Key', 'At least', '50000')) })
  assert.equal(editTable(t, o, true).changed, 50000)
  const out = applyStep(t, o)
  assert.equal(out.rows[49999][0], '49999')
  assert.equal(out.rows[99999][0], 'n-99999')
  assert.equal(t.rows[99999][0], '99999')
  assert.equal(editTable(t, { ...o, scope: { ids: rowIds(t) } }, true).changed, 100000)
})
