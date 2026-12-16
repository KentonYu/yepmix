import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyStep, encode } from '../src/studio.js'
import { mergeOptions, selectedTable, pastePreview } from '../src/recordOps.js'
import { draftColumns } from '../src/columnTypes.js'
import { exportColumns } from '../src/columnSchema.js'

const original = {
  head: ['Code', 'Work Email', 'City', 'Cost', 'Note'],
  prefix: [['keys', 'contacts', '', '', 'private']],
  rows: [
    ['01', 'alice@example.org', '', '10', ''],
    ['02', '', 'Bonn', '15', 'Secret'],
    ['03', 'alice+work@example.org', 'Paris', '', 'VIP'],
    ['04', 'v@example.org', 'Seoul', '18', 'Private'],
  ],
}
const fields = draftColumns(original)
fields[0].unique = true
Object.assign(fields[1], { type: 'Email', enforce: true })
Object.assign(fields[3], { type: 'Number', enforce: true })
fields[4].hidden = true
const t = applyStep(original, { op: 'Manage columns', columns: fields })
const paste = (text, header = true) => ({
  op: 'Paste rows',
  text,
  header,
  fields: pastePreview(t, text, header).fields,
})
test('Record edits preserve untouched rows and respect type and uniqueness, including new rows', () => {
  const values = ['05', 'b@example.org', 'Dublin', '0', 'New']
  const added = applyStep(t, { op: 'New record', values })
  assert.equal(added.rows.length, 5)
  assert.equal(t.rows.length, 4)
  assert.deepEqual(added.rows[4], values)
  const changed = applyStep(t, { op: 'Edit record', row: 1, values })
  assert.deepEqual(changed.rows[1], values)
  assert.equal(changed.rows[0], t.rows[0])
  assert.throws(() => applyStep(added, { op: 'New record', values }), /Duplicate key/)
  assert.throws(
    () => applyStep(t, { op: 'Edit record', row: 1, values: ['05', 'test', '', '', ''] }),
    /column type/,
  )
  for (const row of [-1, 9, '0', 0.5])
    assert.throws(() => applyStep(t, { op: 'Edit record', row, values }), /rows/)
  for (const bad of [['only'], [0, 0, 0, 0, 0], null])
    assert.throws(() => applyStep(t, { op: 'New record', values: bad }), /rows/)
})
test('Merging chooses the fullest record, fills gaps in selection order and flags field conflicts', () => {
  const ids = [0, 2, 1]
  const plan = mergeOptions(t, ids)
  assert.equal(plan.primary, 2)
  assert.equal(mergeOptions(t, [0, 1, 2]).primary, 1)
  assert.deepEqual(plan.original, t.rows[2])
  assert.deepEqual(plan.filled, ['03', 'alice+work@example.org', 'Paris', '10', 'VIP'])
  assert.deepEqual(plan.conflict, [true, true, true, true, true])
  assert.deepEqual(mergeOptions(t, [1, 0, 2], 0).filled, [
    '01',
    'alice@example.org',
    'Bonn',
    '10',
    'Secret',
  ])
  assert.equal(mergeOptions(t, [3, 2]).primary, 3)
  assert.equal(t.rows[0][2], '')
})
test('Manual merge supports field overrides, retains the chosen row position and optionally keeps secondary rows', () => {
  const ids = [2, 0, 1]
  const values = mergeOptions(t, ids, 1).filled
  values[3] = '25'
  const step = { op: 'Merge selected', row: 1, ids, values, remove: true }
  assert.deepEqual(applyStep(t, step).rows, [values, t.rows[3]])
  const keep = applyStep(t, { ...step, remove: false })
  assert.equal(keep.rows.length, 4)
  assert.deepEqual(keep.rows[1], values)
  values[0] = '03'
  assert.throws(() => applyStep(t, { ...step, remove: false }), /Duplicate key/)
  assert.equal(applyStep(t, step).rows[0][0], '03')
  for (const bad of [
    { ids: [0] },
    { ids: [1, 1] },
    { ids: [0, 2] },
    { ids: [1, 9] },
    { remove: 'true' },
  ])
    assert.throws(() => applyStep(t, { ...step, ...bad }))
})
test('Cross-page checked selection follows the current view, rejects stale records and excludes hidden columns on request', async () => {
  const selected = selectedTable(t, [1, 3], [3, 2, 1])
  assert.deepEqual(selected.rows, [t.rows[3], t.rows[1]])
  assert.deepEqual(selected.prefix, [])
  assert.throws(() => selectedTable(t, [1, 0], [3, 2, 1]))
  const copy = exportColumns(selected, { visibleOnly: true })
  const text = new TextDecoder().decode(
    await encode(copy, { format: 'csv', delimiter: '\t', header: false }),
  )
  assert.equal(text, '04\tv@example.org\tSeoul\t18\r\n02\t\tBonn\t15')
  assert.deepEqual(copy.types, [null, 'Email', null, 'Number'])
})
test('Spreadsheet paste maps aliases, preserves leading zeros and quoted tabs, line breaks, trailing blanks', () => {
  const step = paste(
    'Code\tEmail\tCity\tStatus\tCost\r\n005\tc@test.org\t"Paris\tWest"\t"Line 1\r\nLine 2"\t9.25\r\n006\t\tRome\tNew\t\r\n',
  )
  assert.equal(step.fields[1].to, 'Work Email')
  assert.equal(step.fields[3].mode, 'new')
  const out = applyStep(t, step)
  assert.deepEqual(out.head, [...t.head, 'Status'])
  assert.deepEqual(out.rows[4], [
    '005',
    'c@test.org',
    'Paris\tWest',
    '9.25',
    '',
    'Line 1\r\nLine 2',
  ])
  assert.deepEqual(out.rows[5], ['006', '', 'Rome', '', '', 'New'])
  assert.deepEqual(out.rows[0], [...t.rows[0], ''])
  assert.equal(out.properties[4].hidden, true)
  assert.equal(out.types[3], 'Number')
  assert.equal(t.head.length, 5)
})
test('Headerless clipboard starts in visible columns only, supports skipping and new fields', () => {
  const step = paste('005\tignored\tParis\t3\tnew note', false)
  assert.equal(step.fields[4].mode, 'new')
  step.fields[1].mode = 'skip'
  step.fields[4].to = 'Public'
  assert.deepEqual(applyStep(t, step).rows.at(-1), ['005', '', 'Paris', '3', '', 'new note'])
  const names = paste('Code\tCode\tNote\t\n09\t007\tN\tX')
  assert.deepEqual(
    names.fields.map((f) => f.to),
    ['Code', 'Code 2', 'Note 2', 'Column 4'],
  )
})
test('Reject malformed paste, duplicate mappings, hidden targets, and invalid cells before any append', () => {
  for (const text of ['', 'Code\tCity', 'x\ty\n1', 'x\ty\n"quoted\ty'])
    assert.throws(() => paste(text))
  const step = paste('Code\tCity\n99\tBerlin')
  for (const to of ['Note', 'Code', 'missing']) {
    const fields = structuredClone(step.fields)
    fields[1].to = to
    assert.throws(() => applyStep(t, { ...step, fields }), /columns/)
  }
  assert.throws(() => applyStep(t, paste('Code\tCost\n05\t9\n06\tbad')), /column type/)
  assert.throws(() => applyStep(t, paste('Code\n05\n01')), /Duplicate key/)
  assert.equal(t.rows.length, 4)
})
test('Large selections page source examples and include a late value when merging', () => {
  const data = {
    head: ['Value', 'New'],
    rows: Array.from({ length: 100000 }, (_, i) => [String(i), i === 99999 ? 'Last' : '']),
  }
  const ids = data.rows.map((_, i) => i)
  const plan = mergeOptions(data, ids, 0, 19999)
  assert.deepEqual(plan.filled, ['0', 'Last'])
  assert.equal(plan.items.length, 5)
  assert.equal(plan.items.at(-1).id, 99999)
  assert.throws(() => applyStep(data, pastePreviewStep()), /100,000/)
  function pastePreviewStep() {
    const text = 'Value\nextra'
    return { op: 'Paste rows', text, header: true, fields: pastePreview(data, text, true).fields }
  }
})
