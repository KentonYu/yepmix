import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { label, mapping, run } from '../src/batch.ts'
import { toolSlugs } from '../src/offers.ts'
const cases = JSON.parse(readFileSync('tests/jobCases.json'))
const locales = ['de', 'es', 'fr', 'ja', 'zh'].map((k) =>
  JSON.parse(readFileSync('src/locales/' + k + '.json')),
)
test('Every workbook operation has a checked example and a distinct billing key', () => {
  assert.deepEqual(
    Object.keys(cases).sort(),
    readdirSync('src/jobs')
      .map((f) => f.slice(0, -3))
      .sort(),
  )
  assert.equal(Object.keys(toolSlugs).length, 49 + Object.keys(cases).length)
})
for (const [slug, { expected }] of Object.entries(cases)) {
  const job = (await import('../src/jobs/' + slug + '.ts')).default
  test(slug + ' · amounts, column order, localization and bad input', () => {
    assert.ok(Object.values(toolSlugs).includes(slug))
    const head = job.fields.map(label),
      rows = job.sample
    const opt = mapping(job, head, (v) => v)
    const result = run(job, { head, rows }, opt)
    assert.deepEqual(result.tables[0].rows[0], expected)
    for (const t of result.tables) {
      assert.equal(new Set(t.head).size, t.head.length)
      assert.ok(t.rows.every((row) => row.length === t.head.length))
    }
    for (const { messages, tools } of locales) {
      assert.ok(tools[slug].short && tools[slug].name)
      const tr = (x) => messages[x] ?? x
      const keys = [...head, ...result.tables.flatMap((t) => [t.name, ...t.head.filter((_,i)=>!t.rawColumns?.includes(i))])]
      for (const k of keys) assert.ok(messages[k] || /^[A-Z0-9]+$/.test(k), slug + ' ' + k)
      const sheet = { head: head.map(tr).reverse(), rows: rows.map((r) => [...r].reverse()) }
      assert.deepEqual(run(job, sheet, mapping(job, sheet.head, tr)), result)
      for (const t of result.tables) assert.ok(tr(t.name).length <= 31)
    }
    assert.throws(() => run(job, { head, rows: [] }, opt))
    assert.throws(() => run(job, { head, rows }, { ...opt, map: [] }))
    assert.throws(() => run(job, { head, rows: Array(10001).fill(rows[0]) }, opt))
    const i = job.fields.findIndex((f) => !f.startsWith('?'))
    if (i >= 0)
      assert.throws(() =>
        run(job, { head, rows: [rows[0].map((v, j) => (j === i ? '' : v))] }, opt),
      )
  })
}

test('Catalog discounts round half cents up after applying both rate changes', async () => {
  const { default: job } = await import('../src/jobs/catalog-price-update.ts')
  const [result] = job.run(
    [
      ['A', 'Books', '2,50', '0', '7', '0'],
      ['B', 'Toys', '0,01', '50', '50', '0,09'],
    ],
    true,
  )
  assert.deepEqual(result.rows, [
    ['A', 'Books', 2.5, 2.33, 2.33, -0.17],
    ['B', 'Toys', 0.01, 0.01, 0.09, 0.08],
  ])
})

test('Landed cost splits exact half cents and reconciles freight without double counting', async () => {
  const { default: job } = await import('../src/jobs/landed-cost-allocation.ts')
  const [result] = job.run(
    [
      ['1', 'A', '1', '4.10', '0.10', '0.05'],
      ['1', 'B', '1', '5.90', '0.10', '0.05'],
    ],
    false,
  )
  assert.deepEqual(
    result.rows.map((r) => r[3]),
    [0.06, 0.09],
  )
  const [tie] = job.run(
    [
      ['2', 'A', '1', '0.29', '0.50', '0'],
      ['2', 'B', '1', '0.71', '0.50', '0'],
    ],
    false,
  )
  assert.deepEqual(
    tie.rows.map((r) => r[3]),
    [0.15, 0.35],
  )
})
