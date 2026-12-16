import { test } from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { unzipSync, strFromU8 } from 'fflate'
import { applyStep, encode, archive, processTables } from '../src/studio.js'
import { draftColumns, linkFor, validType } from '../src/columnTypes.js'
import { suggestions, columnChecks, manageColumns, exportColumns } from '../src/columnSchema.js'

const table = {
  prefix: [['Ref', 'USD', 'Owner', 'Active', 'Notes']],
  head: ['SKU', 'Amount', 'Person', 'Live', 'Secret'],
  rows: [
    ['01', '1.5', 'x@site.org', 'Yes', 'private-A'],
    ['02', '2', 'y@site.org', '0', 'private-B'],
    ['03', '3', 'z@site.org', '', 'private-C'],
  ],
}
const setup = draftColumns(table)
setup[0] = { ...setup[0], description: 'Reference code', unique: true, width: 240 }
setup[1] = { ...setup[1], type: 'Number', enforce: true }
setup[2] = { ...setup[2], type: 'Email', enforce: true }
setup[3] = { ...setup[3], type: 'Checkbox', enforce: true }
setup[4].hidden = true
const configure = (t = table, columns = setup) => applyStep(t, { op: 'Manage columns', columns })
const json = async (t) => JSON.parse(new TextDecoder().decode(await encode(t, { format: 'json' })))
const edit = (col, value, row = 1) => ({ op: 'Edit cell', col, row, value })
const one = (...strings) => ({ head: ['Value'], rows: strings.map((s) => [s]) })

test('Type suggestions use the first 100 rows, retain codes, and never coerce the input', () => {
  assert.deepEqual(suggestions(table), ['Text', 'Number', 'Email', 'Checkbox', 'Text'])
  const examples = [
    'https://example.org',
    'a'.repeat(71),
    '2024-01-01',
    '2024-02-29T01:30Z',
    'checked',
    '0',
    '001',
    '-1.4',
    'foo',
    '',
  ]
  assert.deepEqual(
    examples.map((s) => suggestions(one(s))[0]),
    [
      'URL',
      'Long text',
      'Date only',
      'Date and time',
      'Checkbox',
      'Checkbox',
      'Text',
      'Number',
      'Text',
      'Text',
    ],
  )
  assert.deepEqual(suggestions({ ...one('123'), head: ['Account ID'] }), ['Text'])
  const t = one(...Array(100).fill('5'), 'oops')
  assert.deepEqual(suggestions(t), ['Number'])
  const columns = draftColumns(t)
  Object.assign(columns[0], { type: 'Number', enforce: true })
  assert.throws(() => configure(t, columns), /Record 101/)
  assert.equal(t.rows[0][0], '5')
})
test('Per-type checks reject malformed dates, numbers and links without fetching them', () => {
  assert.ok(validType('Date and time', '2004-01-02T03:04:05+09:00'))
  assert(!validType('Date and time', '2004-01-02'))
  assert(!validType('Date only', '2023-02-29'))
  assert(!validType('Number', '10 USD'))
  assert(!validType('Email', 'bad@domain'))
  assert.equal(linkFor('Email', 'name+sales@domain.org'), 'mailto:name%2Bsales@domain.org')
  assert.equal(linkFor('Phone', '+1 (212) 222-1234'), 'tel:+12122221234')
  assert.equal(linkFor('URL', 'https://example.org/a'), 'https://example.org/a')
  for (const v of [
    'javascript:alert(1)',
    'file:///a',
    'data:text/plain,a',
    'https://user:pass@example.org',
    '//example.org',
    'https://example.org/a\nb',
  ])
    assert.equal(linkFor('URL', v), undefined)
  assert.equal(linkFor('Email', '\ud800@x.org'), undefined)
})
test('Preview reports all duplicate members, skips blanks and protects downloaded CSV fields', async () => {
  const t = one('=42', '=42', '', '  ', '=42')
  const fields = draftColumns(t)
  fields[0].unique = true
  const result = columnChecks(manageColumns(t, fields), true)
  assert.equal(result.count, 3)
  const issues = Papa.parse(await result.report.text(), { header: true }).data
  assert.deepEqual(
    issues.map((x) => x.Row),
    ['1', '2', '5'],
  )
  assert.equal(issues[0].Value, "'=42")
  assert.throws(() => configure(t, fields), /Duplicate key/)
})
test('Unique typed keys compare numbers, booleans and moments by value and text by exact spelling', () => {
  for (const [type, a, b] of [
    ['Number', '+01.00', '1'],
    ['Date and time', '1970-01-01T01:00:00+01:00', '1970-01-01T00:00:00Z'],
    ['Checkbox', 'yes', 'TRUE'],
  ]) {
    const t = one(a, b),
      columns = draftColumns(t)
    Object.assign(columns[0], { type, enforce: true, unique: true })
    assert.throws(() => configure(t, columns), /Duplicate key/)
    columns[0].type = 'Text'
    assert.deepEqual(configure(t, columns).rows, t.rows)
  }
})
test('Constraints reject cell, bulk, and recipe mutations atomically', () => {
  const t = configure()
  assert.throws(() => applyStep(t, edit('SKU', '01')), /Duplicate key/)
  assert.throws(() => applyStep(t, edit('Person', 'nobody')), /column type/)
  assert.throws(
    () =>
      applyStep(t, {
        op: 'Find and replace',
        col: 'SKU',
        columns: ['SKU'],
        value: '2',
        other: '1',
      }),
    /Duplicate key/,
  )
  assert.throws(
    () => applyStep(t, { op: 'Bulk edit', col: 'Amount', action: 'Set value', value: 'bad' }),
    /column type/,
  )
  assert.equal(applyStep(applyStep(t, { op: 'Add row' }), { op: 'Add row' }).rows.length, 5)
  assert.throws(
    () =>
      processTables([table], {}, [{ op: 'Manage columns', columns: setup }, edit('Live', 'maybe')]),
    /column type/,
  )
  assert.equal(t.rows[1][0], '02')
  assert.equal(t.rows[1][1], '2')
  assert.equal(t.rows[1][3], '0')
})
test('Column order, name, description, width, type and visibility stay aligned through actions', () => {
  const t = configure()
  let next = applyStep(t, { op: 'Rename column', col: 'SKU', value: 'Reference' })
  next = applyStep(next, { op: 'Move right', col: 'Reference' })
  next = applyStep(next, { op: 'Remove column', col: 'Person' })
  next = applyStep(next, { op: 'Resize column', col: 'Reference', width: 306 })
  assert.deepEqual(next.head, ['Amount', 'Reference', 'Live', 'Secret'])
  assert.deepEqual(next.prefix, [['USD', 'Ref', 'Active', 'Notes']])
  assert.equal(next.properties[1].description, 'Reference code')
  assert.equal(next.properties[1].width, 306)
  assert.equal(t.properties[0].width, 240)
  assert.equal(next.properties[3].hidden, true)
  assert.equal(next.types[0], 'Number')
  assert.throws(() => applyStep(next, edit('Reference', '01')), /Duplicate key/)
  const groups = applyStep(next, { op: 'Group and count', col: 'Live' })
  assert.equal(groups.properties, undefined)
  assert.equal(groups.prefix, undefined)
})
test('Visible-only export drops hidden headers, prefix and all private cells before splitting', async () => {
  const t = configure(),
    opts = {
      visibleOnly: true,
      header: true,
      delimiter: ',',
      method: 'Rows per file',
      format: 'csv',
      amount: 1,
    }
  const projected = exportColumns(t, opts)
  assert.deepEqual(projected.prefix, [['Ref', 'USD', 'Owner', 'Active']])
  assert.equal(exportColumns(t, {}), t)
  assert.equal((await json(t))[0].Secret, 'private-A')
  const data = await json(projected)
  assert.deepEqual(
    data.map((r) => r.Live),
    [true, false, null],
  )
  assert.equal(data[0].Amount, 1.5)
  assert.equal(data[0].SKU, '01')
  assert(!Object.hasOwn(data[0], 'Secret'))
  const zip = unzipSync(await archive(projected, opts))
  assert.equal(Object.keys(zip).length, 3)
  for (const bytes of Object.values(zip)) {
    const text = strFromU8(bytes)
    assert.doesNotMatch(text, /private|Secret|Notes/)
    assert.match(text, /SKU,Amount,Person,Live/)
  }
})
test('Explicit checkbox mappings are preserved in mixed columns until validation is enabled', async () => {
  const raw = one('Y', 'no', 'N')
  const t = applyStep(raw, {
    op: 'Convert values',
    col: 'Value',
    target: 'Checkbox',
    destination: 'Value',
    create: false,
    checked: 'Y',
    unchecked: 'N',
  })
  assert.deepEqual(
    (await json(t)).map((r) => r.Value),
    [true, 'no', false],
  )
  const c = draftColumns(t)
  c[0].description = 'Flag'
  assert.deepEqual(await json(configure(t, c)), await json(t))
  c[0].enforce = true
  assert.equal((await json(configure(t, c)))[1].Value, false)
})
test('Creation, deletion and reordering preserve new blanks and avoid prototype name collisions', () => {
  const fields = [
    { ...setup[2], name: '__proto__' },
    { ...setup[0], source: null, name: 'constructor', unique: false },
    setup[1],
  ]
  const next = configure(table, fields)
  assert.deepEqual(next.rows[0], ['x@site.org', '', '1.5'])
  assert.deepEqual(next.prefix, [['Owner', '', 'USD']])
  assert.deepEqual(next.head, ['__proto__', 'constructor', 'Amount'])
  assert.deepEqual(table.rows[0], ['01', '1.5', 'x@site.org', 'Yes', 'private-A'])
})
test('Reject malformed schema steps, including duplicate sources or names, and hiding all columns', () => {
  for (const c of [
    { source: 'missing' },
    { name: 'SKU' },
    { source: 'SKU' },
    { width: -4 },
    { type: 'arbitrary' },
    { unique: true },
    { description: 'x'.repeat(1001) },
  ]) {
    assert.throws(() => configure(table, [setup[0], { ...setup[1], ...c }]))
  }
  assert.throws(
    () =>
      configure(
        table,
        setup.map((c) => ({ ...c, hidden: true })),
      ),
    /visible/,
  )
  assert.throws(() => applyStep(table, { op: 'Resize column', col: 'SKU', width: 2000 }))
})
test('Full-table uniqueness check handles 100,000 rows, including a conflict on the last row', () => {
  const t = { head: ['Key'], rows: Array.from({ length: 100000 }, (_, i) => [String(i)]) }
  const c = draftColumns(t)
  c[0].unique = true
  assert.equal(configure(t, c).rows.length, 100000)
  t.rows.at(-1)[0] = '1'
  const preview = columnChecks(manageColumns(t, c), true)
  assert.deepEqual(
    preview.examples.map((r) => r.row),
    [2, 100000],
  )
})
