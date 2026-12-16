import { test } from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { planUpdate, updatedTable } from '../src/tableUpdate.js'
import { converter, typedCell } from '../src/convertValues.js'
import { applyStep, encode, parts } from '../src/studio.js'
import { editTable } from '../src/bulkEdit.js'

const base = {
  name: 'data.csv',
  head: ['ID', 'Zone', 'Price', 'Name'],
  rows: [
    ['001', 'a', '', 'May'],
    ['001', 'b', '0', 'Li'],
    ['2', 'b', '2', 'Lisa'],
  ],
}
const input = {
  name: 'data.csv',
  head: ['Ref', 'Area', 'Sum', 'Name', 'Role'],
  rows: [
    [' 001 ', 'A', '35', 'May A', 'Manager'],
    ['001', 'b', '9', '  ', 'Analyst'],
    ['1', 'b', '44', 'B', 'CEO'],
  ],
}
const step = {
  mode: 'fill',
  base: 0,
  trim: true,
  fold: true,
  keys: [
    { left: 'ID', right: 'Ref' },
    { left: 'Zone', right: 'Area' },
  ],
  fields: [
    { from: 'Sum', to: 'Price', create: false },
    { from: 'Name', to: 'Name', create: false },
    { from: 'Role', to: 'Job', create: true },
  ],
}
const csv = async (blob) => Papa.parse(await blob.text(), { header: true }).data
test('Update by composite key, soft fill, leading zeros, skip missing, new columns, original intact', async () => {
  const plan = planUpdate(base, input, step)
  assert.deepEqual(plan.table.rows, [
    ['001', 'a', '35', 'May', 'Manager'],
    ['001', 'b', '0', 'Li', 'Analyst'],
    ['2', 'b', '2', 'Lisa', ''],
  ])
  assert.deepEqual(plan.summary, {
    matched: 2,
    updated: 2,
    added: 0,
    unchanged: 0,
    ignored: 1,
    empty: 1,
  })
  assert.equal(plan.extra, 1)
  assert.equal((await csv(plan.report()))[1]['After · Job'], 'Analyst')
  assert.equal(base.rows[0][2], '')
  assert.equal(planUpdate(base, input, { ...step, trim: false }).summary.matched, 1)
  assert.equal(planUpdate(base, input, { ...step, fold: false }).summary.matched, 1)
})
test('Hard update protects blank inputs and existing IDs, adds unmatched records only on request', async () => {
  const out = updatedTable(base, input, { ...step, mode: 'replace', insert: true })
  assert.deepEqual(out.rows, [
    ['001', 'a', '35', 'May A', 'Manager'],
    ['001', 'b', '9', 'Li', 'Analyst'],
    ['2', 'b', '2', 'Lisa', ''],
    ['1', 'b', '44', 'B', 'CEO'],
  ])
  const log = await csv(out.updateLog.log)
  assert.equal(log.length, 3)
  assert.equal(log[0]['Before · Name'], 'May')
  assert.equal(log[2].Action, 'Added')
  const skip = planUpdate(base, input, { ...step, mode: 'skip', insert: true, fields: [] })
  assert.deepEqual(skip.table.rows, [...base.rows, ['1', 'b', '', '']])
  assert.equal(skip.summary.ignored, 2)
})
test('Blank and duplicate keys in either file cannot silently choose a row', async () => {
  const bad = {
    ...input,
    rows: [...input.rows, ['', 'b', '', '', ''], ['=1', 'a', '', '', ''], ['=1', 'a', '', '', '']],
  }
  const opts = { ...step, keys: [step.keys[0]] }
  const plan = planUpdate(base, bad, opts)
  assert.equal(plan.count, 7)
  const log = await csv(plan.report())
  assert.equal(log[0].File, '1. data.csv')
  assert.equal(log[4].Issue, 'Blank key')
  assert.equal(log[6]['Key · ID'], "'=1")
  assert.throws(() => updatedTable(base, bad, opts), /unique ID/)
})
test('Protect key columns, duplicate mappings, conflicting and missing headers', () => {
  for (const field of [
    { from: 'Name', to: 'ID' },
    { from: 'Area', to: 'Price' },
    { from: 'Name', to: 'Name', create: true },
    { from: 'missing', to: 'Price' },
    { from: 'Name', to: 'missing' },
    { from: 'Name', to: ' ', create: true },
  ]) {
    assert.throws(
      () => planUpdate(base, input, { ...step, fields: [{ create: false, ...field }] }),
      /columns/,
    )
  }
  assert.throws(() =>
    planUpdate(base, input, { ...step, fields: [...step.fields, step.fields[0]] }),
  )
})
test('Full 100,000 record update boundary with no input mutation', () => {
  const t = {
    head: ['ID', 'value'],
    rows: Array.from({ length: 100000 }, (_, i) => [String(i), '']),
  }
  const incoming = { ...t, rows: t.rows.map(([id]) => [id, 'x']) }
  const o = {
    mode: 'fill',
    keys: [{ left: 'ID', right: 'ID' }],
    fields: [{ from: 'value', to: 'value', create: false }],
    insert: true,
  }
  const plan = planUpdate(t, incoming, o)
  assert.equal(plan.summary.updated, 100000)
  assert.equal(plan.examples.length, 10)
  assert.equal(t.rows.at(-1)[1], '')
  assert.throws(() => planUpdate(t, { ...incoming, rows: [['new', '1']] }, o), /100,000/)
})
const number = (opts = {}) => converter({ target: 'Number', decimal: 'Dot', ...opts })
test('Number extraction respects explicit separators, first amount and long digits', () => {
  const dot = number(),
    comma = number({ decimal: 'Comma' })
  assert.equal(dot('1,234'), '1234')
  assert.equal(comma('1,234'), '1.234')
  assert.equal(dot('1000 USD with a discount of 50'), '1000')
  assert.equal(comma('EUR -1.234,56'), '-1234.56')
  assert.equal(comma('1\u202f234,56'), '1')
  assert.equal(number({ decimal: 'Comma', spaceGroup: true })('1\u202f234,56'), '1234.56')
  assert.equal(dot('01234567891234567890'), '1234567891234567890')
  assert.equal(dot('-.45'), '-0.45')
  assert.equal(dot('1,23,45'), undefined)
  assert.equal(dot('not a price'), undefined)
  assert.equal(
    number({ target: 'Number to text', decimal: 'Comma', group: true })('-1234567.23'),
    '-1.234.567,23',
  )
})
const date = (formats, options = {}) =>
  converter({ target: 'Date and time', input: 'Date formats', formats, ...options })
test('Date patterns use first match, calendar validity and UTC, including epoch zero', () => {
  const read = date('ISO\ndd/MM/yyyy\nM/d/yyyy HH:mm:ss\nMMMM d, yyyy\nEEEE, MMMM d, yyyy')
  assert.equal(read('02/05/2023'), '2023-05-02T00:00:00.000Z')
  assert.equal(date('MM/dd/yyyy', { target: 'Date only' })('02/05/2023'), '2023-02-05')
  assert.equal(read('2/5/2023 13:34:11'), '2023-02-05T13:34:11.000Z')
  assert.equal(read('February 5, 2023'), '2023-02-05T00:00:00.000Z')
  assert.equal(read('Wednesday, June 5, 2013'), '2013-06-05T00:00:00.000Z')
  assert.equal(read('Thursday, June 5, 2013'), undefined)
  assert.equal(read('31/02/2024'), undefined)
  assert.equal(read('29/02/2024'), '2024-02-29T00:00:00.000Z')
  assert.equal(read('1970-01-01T02:00:00+02:00'), '1970-01-01T00:00:00.000Z')
  assert.equal(date('dd.MM.yy')('12.11.24'), '2024-11-12T00:00:00.000Z')
  assert.equal(date('dd.MM.yy')('12x11y24'), undefined)
  assert.throws(() => date('YYYY-MM-DD'), /format/)
  assert.throws(() => date('yyyy-MM-dd hh:mm'), /format/)
})
test('12 and 24 hour boundaries, escaped date text, explicit Unix units', () => {
  const read = date('yyyy-MM-dd hh:mm a\nyyyy-MM-dd HH:mm')
  assert.equal(read('2026-10-19 24:15'), undefined)
  assert.equal(read('2026-10-19 12:15 AM'), '2026-10-19T00:15:00.000Z')
  assert.equal(read('2026-10-19 11:15 PM'), '2026-10-19T23:15:00.000Z')
  const output = date('ISO', {
    target: 'Date to text',
    format: "'Extra text:' dd-MM-yyyy 'at' h:mm a",
  })
  assert.equal(output('2022-12-12'), 'Extra text: 12-12-2022 at 12:00 AM')
  const unix = (unit) => date('', { input: 'Unix timestamp', unit })
  assert.equal(unix('Auto')('1000'), '1970-01-01T00:16:40.000Z')
  assert.equal(unix('Milliseconds')('1000'), '1970-01-01T00:00:01.000Z')
  assert.equal(unix('Auto')('1609459200000'), unix('Seconds')('1609459200'))
  assert.equal(unix('Seconds')('-1'), '1969-12-31T23:59:59.000Z')
})
const data = {
  head: ['Value', 'Prior'],
  rows: [
    [' Yes ', 'ok'],
    ['NO', 'old'],
    ['Y es', 'keep'],
    ['', 'blank'],
  ],
}
const convert = {
  op: 'Convert values',
  col: 'Value',
  target: 'Checkbox',
  checked: 'YES, true, 1',
  unchecked: 'no, 0',
  create: true,
  destination: 'Active',
}
test('Checkbox conversion separates true, false, empty and unmatched input, report and clear policy', async () => {
  const preview = editTable(data, convert, true)
  assert.deepEqual(
    [preview.converted, preview.failed, preview.blank, preview.changed],
    [2, 1, 1, 2],
  )
  assert.equal((await csv(preview.report))[0].Value, 'Y es')
  const t = applyStep(data, convert)
  assert.deepEqual(
    t.rows.map((r) => r[2]),
    ['TRUE', 'FALSE', '', ''],
  )
  const o = { ...convert, destination: 'Prior', create: false }
  assert.deepEqual(
    applyStep(data, o).rows.map((r) => r[1]),
    ['TRUE', 'FALSE', 'keep', 'blank'],
  )
  assert.deepEqual(
    applyStep(data, { ...o, clear: true }).rows.map((r) => r[1]),
    ['TRUE', 'FALSE', '', 'blank'],
  )
  assert.equal(applyStep(data, { ...convert, unchecked: '' }).rows[1][2], '')
  assert.throws(() => applyStep(data, { ...convert, unchecked: 'TRUE' }), /distinct/)
  assert.throws(() => applyStep(data, { ...convert, destination: 'Prior' }), /columns/)
})
test('Subset conversion only touches selected or filtered rows', () => {
  for (const scope of [{ ids: [1] }, { query: 'NO' }]) {
    const result = applyStep(data, { ...convert, scope })
    assert.deepEqual(
      result.rows.map((r) => r[2]),
      ['', 'FALSE', '', ''],
    )
    assert.throws(
      () => applyStep(data, { ...convert, scope, create: false, destination: 'Prior' }),
      /new column/,
    )
  }
})
test('Column type follows move, rename, remove and split. JSONL respects typed blanks', async () => {
  let out = applyStep(data, convert)
  out = applyStep(out, { op: 'Move left', col: 'Active' })
  out = applyStep(out, { op: 'Rename column', col: 'Active', value: 'Ready' })
  out = applyStep(out, { op: 'Remove column', col: 'Value' })
  assert.deepEqual(out.types, ['Checkbox', null])
  const group = parts(out, { format: 'jsonl', method: 'Rows per file', amount: '3' })[0]
  const values = new TextDecoder()
    .decode(await encode(group, { format: 'jsonl' }))
    .split('\n')
    .map((s) => JSON.parse(s))
  assert.deepEqual(
    values.map((r) => r.Ready),
    [true, false, null],
  )
  assert.equal(values[1].Prior, 'old')
  assert.equal(typedCell('9007199254740993', 'Number'), '9007199254740993')
  assert.equal(typedCell('0.1234567890123456789', 'Number', true), '0.1234567890123456789')
  assert.equal(typedCell('001', 'Number'), '001')
  assert.equal(typedCell('2.25', 'Number'), 2.25)
  assert.equal(typedCell('2024-03-01', 'Date only', true).v, 45352)
})

test('Preview still shows valid hits after many blanks and caps samples without shortening the export', async () => {
  const long = 'x'.repeat(2000)
  const t = { head: ['Value'], rows: [...Array.from({ length: 50 }, () => ['']), ['yes'], [long]] }
  const view = editTable(t, convert, true)
  assert.equal(view.examples[0].after, 'TRUE')
  const fail = view.examples.find((r) => r.failed)
  assert.equal(fail.shortened, true)
  assert.equal(fail.raw.length, 1000)
  assert.equal((await csv(view.report))[0].Value, long)
  const plan = planUpdate(base, { ...input, rows: [['001', 'a', long, '', '']] }, step)
  assert.equal(plan.examples[0].shortened, true)
  assert.equal(plan.examples[0].after.length, 1000)
  assert.equal((await csv(plan.report()))[0]['After · Price'], long)
})
