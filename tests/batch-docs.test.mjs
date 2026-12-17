import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, openSync, closeSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDocument, PDFName, PDFDict, PDFString } from 'pdf-lib'
import {
  billingMap,
  billingSample,
  formSample,
  bills,
  formRows,
  defaults,
  outputName,
  match,
} from '../src/documentRows.ts'
import { filled, inspect, sampleForm, billPdf } from '../src/documentPdf.ts'
import { targets, scopes } from '../src/redactRules.ts'
function readPdf(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'ym-doc-'))
  try {
    const path = join(dir, 'test.pdf')
    writeFileSync(path, bytes)
    const out = join(dir, 'output.txt'),
      log = join(dir, 'errors.txt')
    const fd = openSync(log, 'w')
    try {
      execFileSync('pdftotext', ['-layout', path, out], {
        timeout: 10000,
        stdio: ['ignore', 'ignore', fd],
      })
    } finally {
      closeSync(fd)
    }
    assert.equal(readFileSync(log, 'utf8'), '')
    return readFileSync(out, 'utf8')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const map = billingMap(billingSample.head)
const run = (rows, opts = {}) => bills({ ...billingSample, rows }, map, { ...defaults, ...opts })
const row = (q, p, t, id = '001', name = 'Client') => [
  id,
  name,
  '',
  '2026-05-01',
  '',
  'Item',
  q,
  p,
  t,
]
test('exact half-up line rounding, percentage and zero-decimal currencies', () => {
  const [bill] = run([row('1', '1.005', '5%'), row('2', '0.05', '5')])
  assert.equal(bill.net, '1.11')
  assert.equal(bill.tax, '0.06')
  assert.equal(bill.total, '1.17')
  assert.equal(run([row('1,5', '10,10', '10')], { comma: true })[0].total, '16.67')
  assert.equal(run([row('2', '10.25', '10')], { currency: 'JPY' })[0].total, '23')
})
test('invalid amounts, unmapped columns and ambiguous headers stop the export', () => {
  for (const r of [
    row('0', '1', ''),
    row('1', '-1', ''),
    row('1', '1,000.00', ''),
    row('1', '1', '101'),
    row('1', '1', '%'),
  ])
    assert.throws(() => run([r]), /Record 1/)
  assert.equal(match(['Client ID', 'client_id'], ['client id'])[0], -1)
  assert.throws(
    () =>
      bills(
        billingSample,
        map.map(() => -1),
        defaults,
      ),
    /Map number/,
  )
  assert.throws(
    () =>
      bills(
        billingSample,
        map.map(() => 0),
        defaults,
      ),
    /different column/,
  )
})
test('non-consecutive rows group by text ID and conflicting details never merge', () => {
  const result = run([row('1', '10', '5'), row('1', '20', '5', '1'), row('2', '30', '', '001', '')])
  assert.deepEqual(
    result.map((r) => [r.id, r.total]),
    [
      ['001', '70.50'],
      ['1', '21.00'],
    ],
  )
  for (const i of [1, 2, 3, 4]) {
    const a = row('1', '1', ''),
      b = row('2', '2', '')
    a[i] = 'one'
    b[i] = 'two'
    assert.throws(() => run([a, b]), /differ/)
  }
  assert.throws(() => run([row('1', '1', '', 'A', '')]), /first line/)
  assert(!outputName('invoice', 0, '../folder/a\\:').includes('/'))
  assert.notEqual(outputName('invoice', 0, 'a:b'), outputName('invoice', 1, 'a/b'))
})
test('page, file, cross-document and all-page scopes are independent', () => {
  const pairs = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ]
  assert.deepEqual(
    scopes.map((scope) => pairs.map(([i, j]) => targets({ scope, file: 0, page: 1 }, i, j))),
    [
      [true, true, true, true],
      [false, true, false, true],
      [true, true, false, false],
      [false, true, false, false],
    ],
  )
})
test('form validation catches bad choices and missing or overlong required values', async () => {
  const t = await inspect(await sampleForm())
  const fields = t.fields,
    map = match(
      formSample.head,
      fields.map((f) => f.name),
    )
  const rows = formRows(formSample, fields, map)
  assert.equal(rows[0][3], 'yes')
  assert.equal(rows[1][3], '')
  const invalid = (i, v) => {
    const data = [...formSample.rows[0]]
    data[i] = v
    return () => formRows({ ...formSample, rows: [data] }, fields, map)
  }
  assert.throws(invalid(3, 'unknown'), /Confirmed/)
  assert.throws(invalid(2, 'VIP'), /Plan/)
  fields[0].required = true
  fields[0].max = 12
  assert.throws(invalid(0, ''), /Name/)
  assert.throws(invalid(0, 'Z'.repeat(13)), /Name/)
  assert.throws(() => formRows(formSample, fields, [-1, -1, -1, -1]), /Map at least/)
})
test('unmapped defaults cleared and flattened document has no dangling annotations', async () => {
  const doc = await PDFDocument.load(await sampleForm())
  doc.getForm().getTextField('Name').setText('Previous')
  const t = await inspect(await doc.save())
  const row = ['', '00031', 'Pro', 'yes']
  const edited = await filled(t, row, false)
  assert(!(await PDFDocument.load(edited)).getForm().getTextField('Name').getText())
  const flat = await filled(t, row, true)
  const copy = await PDFDocument.load(flat)
  assert(!copy.catalog.has(PDFName.of('AcroForm')))
  assert.equal(copy.getPage(0).node.Annots()?.size() || 0, 0)
  assert.match(readPdf(flat), /00031/)
  assert.deepEqual(flat, await filled(t, row, true))
})
test('reject flat documents, XFA and signed templates', async () => {
  const empty = await PDFDocument.create()
  empty.addPage()
  await assert.rejects(inspect(await empty.save()), /AcroForm/)
  const doc = await PDFDocument.load(await sampleForm())
  const acro = doc.catalog.lookup(PDFName.of('AcroForm'), PDFDict)
  acro.set(PDFName.of('XFA'), PDFString.of('data'))
  await assert.rejects(inspect(await doc.save()), /AcroForm/)
  acro.delete(PDFName.of('XFA'))
  doc.catalog.set(PDFName.of('Perms'), doc.context.obj({}))
  await assert.rejects(inspect(await doc.save()), /AcroForm/)
})
test('multiple pages keep each item once and a single currency total', async () => {
  const [bill] = run(
    Array.from({ length: 86 }, (_, i) => {
      const r = row('1', '10', '5')
      r[5] = 'SKU-' + String(i).padStart(3, '0')
      return r
    }),
  )
  const bytes = await billPdf(
    bill,
    { ...defaults, seller: 'Office Co', note: 'Net 30' },
    (s) => s,
    (s) => s.length * 0.6,
  )
  assert((await PDFDocument.load(bytes)).getPageCount() > 1)
  const text = readPdf(bytes)
  assert.deepEqual(
    text.match(/SKU-\d+/g),
    bill.items.map((i) => i.name),
  )
  assert.deepEqual(text.match(/USD 903\.00/g), ['USD 903.00'])
})
