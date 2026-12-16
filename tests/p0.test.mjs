import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { readCSV, csv, split, merge, dedupe, compare, lookup } from '../src/data.js'
import { workbook, openWorkbook, combinedWorkbook } from '../src/excel.js'
import { labels, encode, svg, pdf } from '../src/bars.js'

test('CSV quoting, delimiters, leading zeros and formula safety', () => {
  const t = readCSV('\uFEFFID;Note\r\n001;"new\nline"\r\n002;"he said ""yes"""\r\n003;=1+2')
  assert.equal(t.rows[0][1], 'new\nline')
  assert.deepEqual(readCSV(csv(t, false)), t)
  assert.equal(readCSV(csv(t)).rows[2][1], "'=1+2")
  assert.throws(() => readCSV('id,id\n1,2'))
  assert.throws(() => readCSV('id,city\n1,2,3'))
})
test('split keeps order, raw values and unique safe filenames', () => {
  const t = readCSV('id,store\n001,A/B\n002,A:B\n003,\n004,A/B')
  const groups = split(t, 1, {})
  assert.deepEqual(
    groups.map((x) => x.name),
    ['001-A_B', '002-A_B', '003-blank'],
  )
  assert.deepEqual(
    groups[0].rows.map((r) => r[0]),
    ['001', '004'],
  )
  assert.throws(() => split({ rows: Array.from({ length: 201 }, (_, i) => [String(i)]) }, 0, {}))
  assert.deepEqual(openWorkbook(workbook(groups[0]))[0].rows, groups[0].rows)
})
test('deduplication uses composite keys and selectable retention', () => {
  const t = readCSV('name,email,id\nAnn,E,01\n ANN ,e,02\nAnn,F,03\n,,04\n,,05')
  const o = { fold: true, trim: true, skipBlank: true, keep: 'last' }
  assert.deepEqual(dedupe(t, [0, 1], o).removed.rows, [t.rows[0]])
  assert.deepEqual(dedupe(t, [0, 1], { ...o, keep: 'none' }).removed.rows, t.rows.slice(0, 2))
  assert.deepEqual(dedupe(t, [0, 1], { ...o, keep: 'first' }).removed.rows, [t.rows[1]])
})
test('merge matches by column, handles extra fields explicitly', () => {
  const a = readCSV('ID,A\n01,a'),
    b = readCSV('A,ID\na,01\nb,02'),
    c = readCSV('ID,B\n03,c')
  assert.deepEqual(merge([a, b], { distinct: true }).rows, [
    ['01', 'a'],
    ['02', 'b'],
  ])
  assert.throws(() => merge([a, c], {}))
  assert.deepEqual(merge([a, c], { union: true }).rows, [
    ['01', 'a', ''],
    ['03', '', 'c'],
  ])
})
test('lookup catches ambiguous matches and never joins blanks', () => {
  const a = readCSV('ID,A\n01,a\n02,b\n,c'),
    b = readCSV('key,A\n01,X\n01,Y\n,Z')
  assert.throws(() => lookup(a, b, 0, 0, [1], {}))
  const joined = lookup(a, b, 0, 0, [1], { dupes: 'last', inner: true })
  assert.equal(joined.hits, 1)
  assert.equal(joined.missing.rows.length, 2)
  assert.deepEqual(joined.head, ['ID', 'A', 'A 2'])
  assert.deepEqual(joined.rows, [['01', 'a', 'Y']])
})
test('diff reports changed cells, added and removed keys with color rules', () => {
  const a = readCSV('ID,A\n01,a\n02,b'),
    b = readCSV('A,key\nB,02\nz,03')
  const result = compare(a, b, 0, 1, {})
  assert.deepEqual(result.counts, { Added: 1, Removed: 1, Changed: 1 })
  const x = workbook(result)
  assert.deepEqual(openWorkbook(x)[0].rows, result.rows)
  const xml = strFromU8(unzipSync(x)['xl/worksheets/sheet1.xml'])
  assert.match(xml, /conditionalFormatting sqref="A2:E4"/)
  assert.equal(compare(a, b, 0, 1, { fold: true }).counts.Changed, 0)
})
test('barcodes check digits and print quantity', async () => {
  for (const [value, format] of [
    ['4006381333931', 'EAN13'],
    ['036000291452', 'UPC'],
  ]) {
    assert.equal(encode(value, format).length, 95)
    assert.throws(() => encode(value.slice(0, -1) + '0', format))
  }
  const t = readCSV('SKU,qty\nA&B,2\nB,0')
  const out = labels(t, 0, { quantity: 1 })
  assert.equal(out.total, 2)
  assert.equal(out.bad.length, 1)
  assert.match(svg(out.labels[0]), /A&amp;B/)
  assert.ok((await pdf(out.labels, 'Letter')).length > 500)
})
test('multiple Excel worksheets, row limits, safe tab names and duplicate report', () => {
  const t = readCSV('sku,region\n001,[A]\n002,B\n003,[A]')
  const groups = split(t, 1, { method: 'rows', size: 2 })
  assert.deepEqual(
    groups.map((g) => g.rows.length),
    [2, 1],
  )
  assert.throws(() => split(t, 1, { method: 'rows', size: 0 }))
  const reopened = openWorkbook(combinedWorkbook(split(t, 1, {})))
  assert.equal(reopened.length, 2)
  assert.equal(reopened[0].sheet, '001-_A_')
  assert.equal(reopened[0].rows[1][0], '003')
  const audit = dedupe(t, [1], { keep: 'last' }).audit()
  assert.deepEqual(
    audit.rows.map((r) => r[2]),
    ['Removed duplicate', 'Unique', 'Kept duplicate'],
  )
})
