import test from 'node:test'
import assert from 'node:assert/strict'
import { runScript } from '../src/scriptRuntime.js'

const table = {
  head: ['First name', 'Units', 'Active', 'Due', 'Stamp', '__proto__'],
  types: ['Text', 'Number', 'Checkbox', 'Date only', 'Date and time', 'Text'],
  ids: [4, 2, 0],
  rows: ['A', 'B', 'C'].map((name) => [name, '3', 'yes', '2026-02-02', '', 'id']),
}
const run = (code, limit) => runScript({ ...table, code }, limit)
test('script guest has no browser or network bindings and processes typed values', async () => {
  const out = await run(`async function runOnItem(item) {
    console.log([typeof fetch,typeof document,typeof localStorage,typeof indexedDB, typeof postMessage, typeof WebSocket,typeof process,typeof importScripts,typeof navigator])
    if (item['First name']==='B') return null
    if (item['First name']==='C') return
    return {Units:await Promise.resolve(item.Units+1),Active:!item.Active,Due:null,Stamp:new Date('2026-03-02T00:00:00Z'),['__proto__']:item['__proto__']+'!'}
  }`)
  assert.deepEqual(out.patches, [
    [
      4,
      [
        [1, '4'],
        [2, 'FALSE'],
        [3, ''],
        [4, '2026-03-02T00:00:00.000Z'],
        [5, 'id!'],
      ],
    ],
  ])
  assert.deepEqual(JSON.parse(out.logs[0]), Array(9).fill('undefined'))
  assert.equal(out.processed, 3)
  assert.equal(out.edited, 1)
})
test('cache resets, log and preview have bounds', async () => {
  const rows = Array(56).fill(table.rows[0])
  const options = {
    ...table,
    rows,
    ids: rows.map((_, i) => i),
    code: `scriptCache.i=0
    function runOnItem(){console.log('x'.repeat(640)); return {Units:++scriptCache.i}}`,
  }
  const a = await runScript(options)
  assert.deepEqual(a, await runScript(options))
  assert.equal(a.examples.length, 5)
  assert.equal(a.patches.length, 55)
  assert.equal(a.patches.at(-1)[1][0][1], '56')
  assert.equal(a.logs.length, 50)
  assert.equal(a.logs[0].length, 500)
})
test('invalid results and wrong types identify their source record', async () => {
  for (const value of [
    '[]',
    '3',
    '{Unknown:true}',
    '{Units:"4"}',
    '{Active:"no"}',
    '{Due:"2026-02-30"}',
    '{Stamp:123}',
    '{Units:NaN}',
    '{Units:Infinity}',
    '{Units:{}}',
  ]) {
    await assert.rejects(run('function runOnItem(){return ' + value + '}'), /Record 5/)
  }
  await assert.rejects(run('const x = 3'), /Define runOnItem/)
  await assert.rejects(run('function runOnItem(){'), /unexpected|expecting/i)
})
test('unresolved jobs and endless scripts are stopped', async () => {
  await assert.rejects(run('function runOnItem(){return new Promise(()=>{})}'), /Unresolved/)
  await assert.rejects(run('function runOnItem(){while(true){}}', 70), /timed out/)
  await assert.rejects(run('async function runOnItem(){while(true) await 0}', 80), /timed out/)
})
