import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contactCards, guessContacts, mappingError } from '../src/contactCards.js'
import { exportWindow } from '../src/exportWindow.js'
import { exportRows } from '../src/exportRows.js'

test('Contact cards fold at UTF-8 boundaries, escape multiline fields and keep phone text', async () => {
  const long = '王雪😀'.repeat(19)
  const head = [
    'Full name',
    'First_name',
    'Last name',
    'Company',
    'Notes',
    'Phone',
    'Id',
    'Private',
  ]
  const rows = [
    [long, '', '', 'Acme, One;Two', 'line\nEND:VCARD\r\nBEGIN:VCARD\\x', '001', '033', 'secret'],
    ['', 'Jane', 'D;oe', '', '', '+44123', '044', 'secret'],
  ]
  const card = contactCards(
    { head, rows },
    { ...guessContacts(head), custom: [{ key: 'ref', column: 'Id' }] },
  )
  assert.equal(card.type, 'text/vcard;charset=utf-8')
  const s = await card.text()
  assert(s.endsWith('\r\n'))
  assert(s.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
  const lines = s.replace(/\r\n /g, '').split('\r\n')
  assert.equal(lines.filter((l) => l === 'BEGIN:VCARD').length, 2)
  assert.deepEqual(lines.slice(0, 4), [
    'BEGIN:VCARD',
    'VERSION:4.0',
    'KIND:individual',
    'FN:' + long,
  ])
  for (const line of [
    'TEL;VALUE=text:001',
    'TEL;VALUE=text:+44123',
    'ORG:Acme\\, One\\;Two',
    'NOTE:line\\nEND:VCARD\\nBEGIN:VCARD\\\\x',
    'FN:Jane D\\;oe',
    'N:D\\;oe;Jane;;;',
    'X-REF:044',
  ])
    assert(lines.includes(line), line)
  assert(!s.includes('secret'))
})
test('Missing names, duplicate fields and injected property names fail before creating a file', () => {
  const head = ['Name', 'ID', 'Ref']
  const map = guessContacts(head)
  assert.throws(() => contactCards({ head, rows: [['A'], ['  ']] }, map), /Record 2/)
  assert(mappingError(head, { ...map, name: '' }))
  assert(mappingError(head, { ...map, email: 'Name' }))
  for (const key of ['ref', 'id\r\nFN:Bad', 'a:b', '', 'x'.repeat(49)])
    assert(
      mappingError(head, {
        ...map,
        custom: [
          { key: 'REF', column: 'Ref' },
          { key, column: 'ID' },
        ],
      }),
    )
})
const table = {
  head: ['ID', 'Live', 'Time', 'Secret'],
  types: [null, 'Checkbox', 'Date and time', null],
  properties: [null, { aliases: true }, null, { hidden: true }],
  rows: [
    ['003', 'yes', '2025-01-02T01:00:00+01:00', 'x'],
    ['001', '0', 'invalid', 'y'],
    ['002', '', '', 'z'],
  ],
}
const scope = { order: { col: 'ID', desc: false }, query: '0' }
const opts = { range: 'all', format: 'csv', sorted: true, visibleOnly: true }
test('Full CSV slices respect current ordering without filtering and never mutate the source', () => {
  const before = structuredClone(table)
  const chunks = ['0', '2'].map((offset) =>
    exportRows(table, [2, 0], scope, { ...opts, offset, maxCount: '2', standard: true }),
  )
  assert.deepEqual(chunks[0].head, ['ID', 'Live', 'Time'])
  assert.deepEqual(
    chunks.flatMap((t) => t.rows),
    [
      ['001', 'FALSE', 'invalid'],
      ['002', '', ''],
      ['003', 'TRUE', '2025-01-02T00:00:00.000Z'],
    ],
  )
  assert.deepEqual(
    exportRows(table, [2, 0], scope, { ...opts, sorted: false }).rows[0],
    table.rows[0].slice(0, 3),
  )
  assert.deepEqual(table, before)
  for (const offset of ['-1', '3', '0.5', '1e0', '999999999999999999'])
    assert(exportWindow(3, { offset }).error)
  assert(exportWindow(3, { maxCount: '0' }).error)
})
test('Filtered and checked exports use cached matches, ignore CSV slice limits and reject stale selections', () => {
  const rows = (range, ids, sorted = true) =>
    exportRows(
      table,
      [2, 0],
      scope,
      { ...opts, range, sorted, offset: '2', maxCount: '1' },
      ids,
    ).rows.map((r) => r[0])
  assert.deepEqual(rows('selected', [0, 2]), ['002', '003'])
  assert.deepEqual(rows('matches'), ['002', '003'])
  assert.deepEqual(rows('matches', null, false), ['003', '002'])
  assert.throws(() => rows('selected', [1]))
  assert.throws(() => rows('selected', []))
  assert.throws(() => exportRows(table, [0, 1, 2], {}, { ...opts, range: 'matches' }))
})
