import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, PDFName, degrees } from 'pdf-lib'
import { unzipSync } from 'fflate'
import { mkdtempSync, writeFileSync, rmSync, readFileSync, openSync, closeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { defaults, limits, plan } from '../src/stamp.ts'
import { frame, stamp, processJob } from '../src/stampPdf.ts'

const run = (m) => processJob(m, () => {})
const entry = (name, pages) => ({ file: new File([], name), pages })
const fixture = async (edit = () => {}, name = 'test.pdf') => {
  const doc = await PDFDocument.create()
  const page = doc.addPage([440, 650])
  page.drawText('Invoice total 100.00', { x: 48, y: 500, size: 12 })
  edit(doc, page)
  const file = new File([await doc.save()], name, { type: 'application/pdf' })
  return { file, pages: doc.getPageCount() }
}
function extract(bytes, flags = ['-layout']) {
  const folder = mkdtempSync(join(tmpdir(), 'yepmix-stamps-'))
  try {
    const path = join(folder, 'test.pdf')
    writeFileSync(path, bytes)
    const out = join(folder, 'output.txt')
    const log = join(folder, 'errors.txt')
    const fd = openSync(log, 'w')
    try {
      execFileSync('pdftotext', [...flags, path, out], {
        stdio: ['ignore', 'ignore', fd],
        timeout: 10000,
      })
    } finally {
      closeSync(fd)
    }
    assert.equal(readFileSync(log, 'utf8'), '')
    return readFileSync(out, 'utf8')
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
test('numbering crosses digit boundaries and respects queue order, restart and per-file page totals', () => {
  const files = [entry('one.pdf', 2), entry('two.pdf', 4)]
  const opts = { ...defaults, digits: 2, start: '99', prefix: 'INV-' }
  const jobs = plan(files, opts)
  assert.equal(jobs[0].last, 'INV-100')
  assert.equal(jobs[1].first, 'INV-101')
  assert.equal(plan(files.toReversed(), opts)[1].first, 'INV-103')
  assert.equal(plan(files, { ...opts, restart: true })[1].first, 'INV-99')
  assert.equal(plan(files, { ...opts, mode: 'Page numbers' })[1].last, '4 / 4')
  assert.equal(plan(files, { ...opts, mode: 'No numbering', mark: 'Proof' })[1].first, '')
})
test('file, byte, page and setting limits are checked before producing a result', () => {
  const a = entry('one.pdf', 20)
  assert.equal(plan(Array(50).fill(a), defaults).length, 50)
  assert.throws(() => plan(Array(51).fill(a), defaults), /50 PDFs/)
  assert.throws(() => limits([{ size: 100 * 1024 ** 2 + 1 }]), /100 MB/)
  assert.throws(() => plan([a, entry('x', 981)], defaults), /1,000/)
  assert.throws(() => plan([a], { ...defaults, mode: 'No numbering', mark: '  ' }), /watermark/)
  for (const start of ['-1', '1e3', '', '1.2', '1000000000'])
    assert.throws(() => plan([a], { ...defaults, start }), /starting number/)
  assert.throws(() => plan([a], { ...defaults, prefix: '🍎' }), /English letters/)
})
test('reject malformed PDFs, encryption, signature dictionaries, forms and invalid dimensions', async () => {
  const inspect = (file) => run({ action: 'inspect', files: [file] })
  await assert.rejects(inspect(new File(['bad'], 'bad.pdf')), /unreadable/)
  const encrypted = await fixture((doc) => {
    doc.context.trailerInfo.Encrypt = doc.context.register(doc.context.obj({ Filter: 'Standard' }))
  })
  await assert.rejects(inspect(encrypted.file), /password protected/)
  const signed = await fixture((doc) =>
    doc.context.register(doc.context.obj({ Type: 'Sig', ByteRange: [0, 12] })),
  )
  await assert.rejects(inspect(signed.file), /unsigned/)
  await assert.rejects(
    inspect((await fixture((doc) => doc.getForm().createTextField('Amount'))).file),
    /form fields/,
  )
  await assert.rejects(inspect((await fixture((_, p) => p.setSize(30, 100))).file), /Unsupported/)
})
test('each mark is inside the displayed crop on portrait and rotated pages', async () => {
  const item = await fixture((doc, page) => {
    for (const angle of [0, 90, 180, 270]) {
      const p = angle === 0 ? page : doc.addPage([440, 650])
      p.setCropBox(15, 30, 400, 600)
      p.setRotation(degrees(angle))
      assert.equal(frame(p).width, angle % 180 === 0 ? 400 : 600)
    }
  })
  const bytes = await stamp(plan([item], defaults)[0], defaults)
  const bbox = extract(bytes, ['-cropbox', '-bbox'])
  const words = Array.from(bbox.matchAll(/xMax="([\d.]+)" yMax="([\d.]+)">DOC-(\d+)/g))
  assert.equal(words.length, 4)
  for (const [i, word] of words.entries()) {
    assert.equal(+word[3], i + 1)
    assert.ok(Math.abs(+word[1] - (i % 2 ? 579 : 379)) < 1)
    assert.ok(Math.abs(+word[2] - (i % 2 ? 381 : 581)) < 1)
  }
  assert.match(extract(bytes), /Invoice total 100\.00/)
  assert.doesNotMatch(extract(Buffer.from(await item.file.arrayBuffer())), /DOC-/)
})
test('shared page content arrays get independent stamp streams', async () => {
  const item = await fixture((doc, p) => {
    const copy = doc.addPage([440, 650])
    const shared = doc.context.register(p.node.Contents())
    p.node.set(PDFName.Contents, shared)
    copy.node.set(PDFName.Contents, shared)
    copy.node.set(PDFName.Resources, p.node.Resources())
  })
  const text = extract(await stamp(plan([item], defaults)[0], defaults)).split('\f')
  for (let i = 0; i < 2; i++) assert.deepEqual(text[i].match(/DOC-\d+/g), ['DOC-00000' + (i + 1)])
})
test('ZIP file names are disjoint and path safe, and CSV values cannot start formulas', async () => {
  const item = await fixture(undefined, '=X/../quote.pdf')
  const opts = { ...defaults, prefix: '=VALUE' }
  const jobs = plan([item, item], opts)
  const result = await run({ action: 'stamp', jobs, opts })
  const zip = unzipSync(result.bytes)
  assert.equal(Object.keys(zip).length, 3)
  assert.ok(Object.keys(zip).every((n) => !n.includes('/')))
  const index = Buffer.from(zip['index.csv']).toString()
  assert.match(index, /'=X/)
  assert.match(index, /'=VALUE000002/)
  assert.match(extract(zip[jobs[0].name]), /=VALUE000001/)
})
test('one PDF retains page count and page number labels with no ZIP', async () => {
  const item = await fixture((doc) => doc.addPage())
  const opts = { ...defaults, mode: 'Page numbers', position: 'Top center' }
  const r = await run({ action: 'stamp', jobs: plan([item], opts), opts })
  assert.match(r.name, /\.pdf$/)
  assert.equal((await PDFDocument.load(r.bytes)).getPageCount(), 2)
  assert.match(extract(r.bytes), /2\s*\/\s*2/)
})

test('50 twenty-page documents stay separate and reach number 1000 in one ZIP', async () => {
  const item = await fixture((doc) => {
    for (let i = 1; i < 20; i++) doc.addPage()
  })
  const jobs = plan(Array(50).fill(item), defaults)
  const { bytes } = await run({ action: 'stamp', jobs, opts: defaults })
  const zip = unzipSync(bytes)
  assert.equal(Object.keys(zip).length, 51)
  const last = zip[jobs.at(-1).name]
  assert.equal((await PDFDocument.load(last)).getPageCount(), 20)
  assert.match(extract(last), /DOC-001000/)
  assert.match(Buffer.from(zip['index.csv']).toString(), /20,DOC-000981,DOC-001000/)
})
