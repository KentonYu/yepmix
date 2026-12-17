import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib'
import { unzipSync } from 'fflate'
import { initial, makePlan, reference } from '../src/pdfParts.ts'
import { processJob } from '../src/stampPdf.ts'

const source = (text, name = 'Bills.pdf') => ({
  file: new File([], name),
  pages: text.length,
  text: text.map((line) => (line ? [line] : [])),
})
const settings = (patch) => ({ ...initial, ...patch })
const parts = (src, opts = {}, cuts = {}, edits = {}) => makePlan(src, settings(opts), cuts, edits)
test('invoice and order labels support leading zeros and localized variants', () => {
  for (const label of [
    'Invoice no.',
    'Invoice #',
    'INVOICE NUMBER:',
    'Rechnungsnummer:',
    'Rechnung Nr.',
    'Facture n°',
    'Factura Nº',
    '請求書番号：',
    '发票号码：',
  ]) {
    assert.equal(reference([label + ' INV-0001'], initial), 'INV-0001', label)
  }
  for (const label of [
    'PO #',
    'Purchase Order:',
    'Bestellnummer:',
    'Commande N°',
    'Pedido número',
    '注文番号：',
  ]) {
    assert.equal(
      reference([label + ' PO-0002'], settings({ reference: 'Order number' })),
      'PO-0002',
      label,
    )
  }
  assert.equal(reference(['Invoice No.', '00345'], initial), '00345')
  assert.equal(reference(['Invoice Date: 2026-02-01', 'Amount 45'], initial), '')
  assert.equal(reference(['Invoice 123', 'Invoice 456'], initial), '')
  assert.equal(reference(['Invoice 123    Invoice 456'], initial), '')
  assert.equal(reference(['Port500'], settings({ reference: 'Order number' })), '')
})
test('custom labels are literal, can use the next line, and preserve names with spaces', () => {
  const labels = settings({ reference: 'Text after label', label: '[Customer].*' })
  assert.equal(reference(['[customer].*: Oak & Elm'], labels), 'Oak & Elm')
  assert.equal(reference(['[Customer].*', '東京商店'], labels), '東京商店')
  assert.equal(reference(['Customer: Hall'], labels), '')
})
test('adjacent references join within one source only, gaps and missing references stay visible', () => {
  const a = source(['Invoice #01', 'Invoice #01', null, null, 'Invoice #01', 'Invoice #02'])
  const b = source(['Invoice #02'])
  const job = parts([a, b])
  assert.deepEqual(
    job.map((p) => [p.from, p.to]),
    [
      [0, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 5],
      [0, 0],
    ],
  )
  assert.deepEqual(
    job.filter((p) => p.missing).map((p) => p.name),
    ['Bills-p003.pdf', 'Bills-p004.pdf'],
  )
  assert.equal(job[3].name, '01 (2).pdf')
  assert.equal(job[5].name, '02 (2).pdf')
})
test('manual boundaries and intervals conserve every page in the original order', () => {
  const sources = [source(Array(71).fill('Invoice #42')), source(Array(9).fill('Invoice #42'))]
  for (const interval of ['1', '2', '4', '1000']) {
    const jobs = parts(
      sources,
      { division: 'Every N pages', interval },
      { '0-1': true, '0-2': false, '1-0': false },
    )
    for (const [i, s] of sources.entries()) {
      const actual = jobs
        .filter((j) => j.source === i)
        .flatMap((j) => Array.from({ length: j.to - j.from + 1 }, (_, i) => i + j.from))
      assert.deepEqual(
        actual,
        s.text.map((_, i) => i),
      )
    }
  }
  for (const interval of ['', '0', '-1', '2.1', '1e2', '1001'])
    assert.throws(() => parts(sources, { division: 'Every N pages', interval }), /1,000 pages/)
  assert.equal(parts(sources, { division: 'Rename only' }, { '0-4': true }).length, 2)
  assert.throws(
    () => parts(sources, { reference: 'Text after label', label: '   ' }),
    /Enter a label/,
  )
})
test('manual names, Unicode, file paths and duplicates cannot overwrite other PDFs', () => {
  const jobs = parts(
    [source([null, null, null, null, null])],
    {},
    {},
    {
      '0-0': '../bad\\name.pdf',
      '0-1': 'CON',
      '0-2': 'Été',
      '0-3': 'E\u0301te\u0301',
      '0-4': 'Case.pdf',
    },
  )
  assert.equal(jobs[0].name, '_bad_name.pdf')
  assert.equal(jobs[1].name, '_CON.pdf')
  assert.equal(jobs[2].name, 'Été.pdf')
  assert.equal(jobs[3].name, 'Été (2).pdf')
  assert.equal(jobs[4].name, 'Case.pdf')
  assert.equal(jobs.filter((p) => p.missing).length, 0)
  const names = parts([source(Array(1000).fill('Invoice 42'))], { division: 'Every N pages' })
  assert.equal(new Set(names.map((p) => p.name)).size, 1000)
  assert.throws(() => parts([source(Array(1001).fill(''))]), /1,000 pages/)
  assert.throws(() => parts(Array(51).fill(source(['']))), /50 PDFs/)
})
async function fixture(type) {
  const doc = await PDFDocument.create()
  const a = doc.addPage([320, 400]),
    b = doc.addPage([530, 710])
  a.drawText('Invoice 123')
  b.drawText('Invoice 456')
  const annotation = doc.context.obj({
    Type: 'Annot',
    Subtype: type,
    Rect: [0, 0, 10, 10],
    Dest: [b.ref, 'Fit'],
  })
  a.node.addAnnot(doc.context.register(annotation))
  const bytes = await doc.save()
  const file = new File([bytes], '=test.pdf', { type: 'application/pdf' })
  return { ...source(['Invoice 123', 'Invoice 456']), file }
}
const run = (s, parts) => processJob({ action: 'partition', files: [s.file], parts }, () => {})
test('links do not carry a destination page into split documents and CSV index escapes formulas', async () => {
  const s = await fixture('Link')
  const out = unzipSync((await run(s, parts([s]))).bytes)
  for (const [i, name] of ['123.pdf', '456.pdf'].entries()) {
    const doc = await PDFDocument.load(out[name])
    assert.equal(doc.getPageCount(), 1)
    assert.equal(doc.getPage(0).getWidth(), i === 0 ? 320 : 530)
    assert.equal(doc.getPage(0).node.Annots(), undefined)
    const pages = doc.context
      .enumerateIndirectObjects()
      .filter(([, v]) => v instanceof PDFDict && v.get(PDFName.of('Type')) === PDFName.of('Page'))
    assert.equal(pages.length, 1)
  }
  assert.match(Buffer.from(out['index.csv']).toString(), /'=test.pdf,2,2,456.pdf/)
})
test('annotation loss and incomplete split plans fail closed, rename keeps every byte', async () => {
  const s = await fixture('Highlight')
  await assert.rejects(run(s, parts([s])), /page annotations/)
  const rename = parts([s], { division: 'Rename only' })
  const out = unzipSync((await run(s, rename)).bytes)
  assert.deepEqual(Buffer.from(out['123.pdf']), Buffer.from(await s.file.arrayBuffer()))
  await assert.rejects(run(s, parts([s]).slice(1)), /Could not process/)
})
