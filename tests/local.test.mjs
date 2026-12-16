import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locationOf, snapshot, createEntry, checkDirectory } from '../src/localCollections.js'

const table = {
  head: ['ID', 'Private'],
  rows: [['001', 'x']],
  types: [null, 'Text'],
  properties: [{ unique: true }, { hidden: true }],
  updateLog: { raw: 'hidden' },
  prefix: [['title', 'title']],
}
const filters = [{ name: 'Test', filter: {} }]
test('Collection snapshots retain rows, types, hidden columns and saved filters without logs or unrelated metadata', () => {
  const full = snapshot(table, filters)
  assert.deepEqual(Object.keys(full.table).sort(), ['head', 'properties', 'rows', 'types'])
  assert.deepEqual(full.saved, filters)
  assert.deepEqual(full.table.rows, table.rows)
  const empty = snapshot(table, filters, false, false)
  assert.deepEqual(empty.table.rows, [])
  assert.deepEqual(empty.saved, [])
  assert.equal(empty.table.properties[0].unique, true)
  assert.equal(empty.table.properties[1].hidden, true)
  const entry = createEntry({ name: ' Notes ', folder: ' Project / Sales ' }, full)
  assert.equal(entry.folder, 'Project/Sales')
  assert.equal(entry.name, 'Notes')
  assert.equal(entry.count, 1)
  assert(!JSON.stringify(entry).includes('Private'))
  const next = createEntry(entry, empty, entry)
  assert.equal(next.id, entry.id)
  assert.notEqual(next.version, entry.version)
})
test('Directory revision checks apply to all collections before an overwrite, move or deletion', () => {
  const a = { id: 'a', name: 'A', folder: '', version: '1' }
  const b = { id: 'b', name: 'B', folder: '', version: '2' }
  const list = [a, b]
  assert.throws(
    () => checkDirectory(list, [a, { ...b, version: '1' }], [], ['a', 'b']),
    /another tab/,
  )
  assert.throws(
    () => checkDirectory(list, [], [{ ...a, id: 'c' }], []),
    /different collection name/,
  )
  assert.deepEqual(checkDirectory(list, [a], [], ['a']), [b])
  assert.equal(checkDirectory(list, [a], [{ ...b, name: 'A', folder: 'Nested' }], []).length, 2)
  assert.deepEqual(list, [a, b])
})
test('Names and nested folder paths reject ambiguous inputs', () => {
  for (const name of ['', '   ', 'a/b']) assert.throws(() => locationOf({ name }))
  for (const folder of ['a/../b', 'x/'.repeat(11)])
    assert.throws(() => locationOf({ name: 'a', folder }))
  assert.equal(locationOf({ name: 'a', folder: ' / 2026 // Invoices ' }).folder, '2026/Invoices')
})
