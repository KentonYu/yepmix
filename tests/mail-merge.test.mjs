import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { at, initial, layout, merge, papers, position, sample, suggest } from '../src/mailMerge.ts'
import { printPDF } from '../src/addressPdf.ts'

const template = suggest(sample.head, 'City first')
const near = (v, w) => assert.ok(Math.abs(v - w) < 0.00001, v + ' != ' + w)
test('nine stocks have centered, disjoint slots and actual-size alignment pages', async () => {
  assert.equal(Object.keys(papers).length, 9)
  for (const [paper, p] of Object.entries(papers)) {
    const start = position(p, 0),
      end = position(p, p.rows * p.cols - 1)
    assert.ok(start.x >= 0 && start.y >= 0 && p.pitch >= p.width)
    near(p.w - end.x - p.width, start.x)
    near(p.h - end.y - p.height, start.y)
    const shifted = position(p, 0, 1.25, -2)
    near(shifted.x - start.x, (1.25 * 72) / 25.4)
    near(shifted.y - start.y, (-2 * 72) / 25.4)
    const pdf = await PDFDocument.load(await printPDF({ ...initial, paper }))
    assert.equal(pdf.getPageCount(), 1)
    const { width, height } = pdf.getPage(0).getSize()
    near(width, p.w)
    near(height, p.h)
  }
  assert.deepEqual(position(papers['5160'], 29), { x: 409.5, y: 684 })
  assert.deepEqual(position(papers['5163'], 0), { x: 13.5, y: 36 })
  near(position(papers.L7160, 0).x, (7.25 * 72) / 25.4)
  near(position(papers.L7163, 0).y, (15.15 * 72) / 25.4)
})
test('first unused slot applies only to the first sheet, including copies', () => {
  const opts = { ...initial, start: 30, copies: 2 }
  const batch = merge(sample, template, opts)
  assert.equal(batch.pages, 2)
  assert.equal(at(batch, opts, 0, 28), undefined)
  assert.deepEqual(at(batch, opts, 0, 29).lines, [
    'Casey Park',
    'Elm Studio',
    '18 Maple Lane',
    'Portland ME 04101',
    'USA',
  ])
  assert.equal(at(batch, opts, 1, 0), at(batch, opts, 0, 29))
  assert.equal(at(batch, opts, 1, 1).row, 3)
  assert.equal(at(batch, opts, 1, 10).row, 7)
  assert.equal(at(batch, opts, 1, 11), undefined)
})
test('shipping fields take priority over order IDs and billing data', () => {
  const head = [
    'Name',
    'Shipping First Name',
    'Shipping Last Name',
    'Billing Address1',
    'Shipping Address1',
    'Shipping Zip',
    'Shipping City',
    'Zip',
  ]
  const rows = [['#431', 'Rosa', 'Luna', 'Ignore', 'Calle 3', '01100', 'Town', 'Wrong']]
  assert.deepEqual(
    merge({ head, rows }, suggest(head, 'Postal code first'), initial).labels[0].lines,
    ['Rosa Luna', 'Calle 3', '01100 Town'],
  )
  assert.equal(
    suggest(['PLZ', 'Ort', 'Straße', 'Vorname', 'Nachname'], 'Postal code first'),
    '{{Vorname}} {{Nachname}}\n{{Straße}}\n{{PLZ}} {{Ort}}',
  )
  assert.equal(
    suggest(['名', '姓', '郵便番号', '都道府県', '市区町村', '住所1'], 'Japan'),
    '{{郵便番号}}\n{{都道府県}}{{市区町村}}{{住所1}}\n{{姓}} {{名}}',
  )
})
test('ignore blank records, normalize whitespace and warn for missing mapped values once per source row', () => {
  const sheet = {
    head: ['Name', 'Address', 'ZIP', 'Unused'],
    rows: [
      ['A', '  Street\nUnit 3 ', '', 'B'],
      ['  ', '', '', 'X'],
      ['A', 'Street\nUnit   3', '', 'C'],
      ['B', '', '1234', ''],
    ],
  }
  const opts = { ...initial, copies: 2, skipDuplicates: true }
  const batch = merge(sheet, 'To {{Name}}\r\n{{Address}}\n{{ZIP}}', opts)
  assert.equal(batch.blank, 1)
  assert.equal(batch.duplicates, 1)
  assert.equal(batch.labels.length, 4)
  assert.deepEqual(batch.labels[0].lines, ['To A', 'Street', 'Unit 3'])
  assert.deepEqual(batch.incomplete, [2, 5])
  assert.deepEqual(merge(sheet, '{{Name}}', initial).incomplete, [])
  assert.equal(merge(sheet, '{{Name}}', initial).labels.length, 3)
})
test('reject malformed references, empty layouts and invalid print runs', () => {
  for (const tpl of ['{{Missing}}', '{{Name}}\n{{Broken', '{{Name}} }}'])
    assert.throws(() => merge(sample, tpl, initial), /Unknown column/)
  assert.throws(() => merge(sample, 'hello', initial), /Insert at least/)
  assert.throws(() => merge({ head: ['Name'], rows: [[' ']] }, 'Hi {{Name}}', initial), /No rows/)
  for (const variant of [
    { start: 0 },
    { start: 31 },
    { start: 1.5 },
    { copies: 0 },
    { copies: 51 },
  ])
    assert.throws(() => merge(sample, template, { ...initial, ...variant }), /starting position/)
  const run = (n) =>
    merge({ ...sample, rows: Array(n).fill(sample.rows[0]) }, template, { ...initial, copies: 50 })
  assert.equal(run(20).labels.length, 1000)
  assert.throws(() => run(21), /1,000/)
  assert.throws(() => merge(sample, 'x'.repeat(2000) + '{{Name}}', initial), /Shorten/)
})
test('fit without losing characters or clipping text below 7 pt', () => {
  const measure = (s) => Array.from(s).length
  const address = '東京𠮷野'.repeat(7)
  const wrapped = layout([address, 'ZIP'], initial, measure)
  assert.equal(wrapped.lines.map((l) => l.text).join(''), address + 'ZIP')
  assert.ok(wrapped.lines[1].bold && !wrapped.lines.at(-1).bold)
  assert.equal(layout(['X'.repeat(24)], initial, measure).size, 7)
  assert.equal(layout(['X'.repeat(25)], initial, measure), null)
  assert.equal(layout(Array(8).fill('X'), initial, measure), null)
})
