import { chromium } from 'playwright'
import { PDFDocument, PDFName, degrees } from 'pdf-lib'
import { utils, write } from '@e965/xlsx'
import { unzipSync } from 'fflate'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { sampleForm } from '../src/documentPdf.ts'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 950 } })
  p.setDefaultTimeout(live ? 30000 : 12000)
  const errors = [],
    checks = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^(blob:|data:)/.test(r.url())) return
    if (new URL(r.url()).origin !== base || /SecretCo|secret.pdf|PrivateTest/.test(r.url()))
      errors.push(r.url())
    if (r.method() === 'GET') return
    const body = r.postDataJSON()
    if (
      !/\/api\/payments\/(access|status)$/.test(r.url()) ||
      Object.keys(body).sort().join() !== 'batch,plan,tool' ||
      !/^[a-f0-9-]{36}$/.test(body.batch)
    )
      errors.push(r.url())
    if (r.url().endsWith('/access')) checks.push(body.tool)
  })
  const role = (kind, name) => p.getByRole(kind, { name, exact: true })
  const click = (name) => role('button', name).click()
  const choose = async (key, v) => {
    await role('combobox', key).click()
    await role('option', v).click()
  }
  const shot = async (n) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/docs-' + n + '.png', fullPage: true })
  }
  const fit = async () =>
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const download = async () => {
    const [d] = await Promise.all([
      p.waitForEvent('download'),
      p.locator('button.btn').filter({ hasText: 'Download ZIP' }).click(),
    ])
    return unzipSync(await readFile(await d.path()))
  }
  const text = (bytes) =>
    execFileSync('pdftotext', ['-layout', '-', '-'], { input: bytes }).toString()
  const open = async (slug) => p.goto(base + '/' + slug, { waitUntil: 'networkidle' })
  const upload = async (files) => p.locator('input[type=file]').setInputFiles(files)
  const spreadsheet = (rows) => {
    const book = utils.book_new()
    utils.book_append_sheet(book, utils.aoa_to_sheet(rows), 'Sheet1')
    return {
      name: 'PrivateTest.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: write(book, { type: 'buffer', bookType: 'xlsx' }),
    }
  }
  const ready = async () => {
    await p.locator('.stampPaper img').evaluate((i) => i.decode())
    await fit()
  }
  const pdf = (name, data) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(data) })
  await open('invoice-quote-generator')
  await click('Try a sample')
  await ready()
  await shot('invoice')
  const demo = await download()
  assert.equal(Object.keys(demo).length, 2)
  const invoice = text(demo['invoice-001-1042.pdf'])
  assert.match(invoice, /437.85/)
  assert.match(invoice, /Print proofs/)
  await click('Start over')
  await upload(
    spreadsheet([
      ['Number', 'Customer', 'Item', 'Quantity', 'Unit price', 'Tax %'],
      ['00027', 'SecretCo', 'Books', 2, '9.99', 5],
      ['00028', 'Other', 'Pens', 1, '12.00', 10],
      ['00027', 'SecretCo', 'Pencils', 3, '0.99', 5],
    ]),
  )
  await choose('Document type', 'Quote')
  await p.getByLabel('Seller name and contact').fill('PrivateTest Co')
  await ready()
  const docs = await download()
  const quote = text(docs['quote-001-00027.pdf'])
  for (const token of ['PrivateTest', 'SecretCo', 'Books', 'Pencils', 'USD 24.10', 'Quote'])
    assert(quote.includes(token), quote)
  assert(!quote.includes('Other'))
  assert(text(docs['quote-002-00028.pdf']).includes('13.20'))
  const repeat = await download()
  assert.deepEqual(docs, repeat)
  console.log('PASS XLSX grouping, leading zeros, tax, invoice, quote and repeat')
  await open('bulk-fill-pdf-forms')
  await click('Try a sample')
  await ready()
  await shot('form')
  const forms = await download()
  assert.equal((await PDFDocument.load(forms['form-001.pdf'])).getForm().getFields().length, 0)
  assert.match(text(forms['form-002.pdf']), /Sam Rivera/)
  await click('Start over')
  await upload(
    spreadsheet([
      ['Name', 'Member ID', 'Plan', 'Confirmed'],
      ['SecretCo', '00071', 'Pro', 'Yes'],
      ['山田 太郎', '00072', 'Standard', 'No'],
    ]),
  )
  await p.getByRole('button', { name: 'Choose fillable PDF' }).waitFor()
  await upload(pdf('secret.pdf', await sampleForm()))
  await ready()
  await p.getByLabel('Flatten filled fields').uncheck()
  await ready()
  const editable = await download()
  for (const [i, data] of Object.values(editable).entries()) {
    const f = (await PDFDocument.load(data)).getForm()
    assert.equal(f.getTextField('Name').getText(), i ? '山田 太郎' : 'SecretCo')
    assert.equal(f.getTextField('Member ID').getText(), i ? '00072' : '00071')
    assert.equal(f.getCheckBox('Confirmed').isChecked(), !i)
    assert.equal(f.getDropdown('Plan').getSelected()[0], i ? 'Standard' : 'Pro')
  }
  console.log('PASS editable and flattened forms, blank template and separate records')
  await open('batch-pdf-redactor')
  const files = []
  for (const i of [0, 1]) {
    const doc = await PDFDocument.create()
    doc.setTitle('PrivateTest secret')
    await doc.attach(new TextEncoder().encode('PrivateTest attachment'), 'secret.txt')
    for (const n of [0, 1]) {
      const page = doc.addPage([400, 400])
      if (n) page.setRotation(degrees(90))
      page.drawText('PrivateTest', { x: 161, y: 198, size: 12 })
      page.drawText('Keep', { x: 15, y: 350, size: 16 })
    }
    files.push(pdf('secret' + i + '.pdf', await doc.save()))
  }
  await upload(files)
  const img = p.locator('.areaCanvas img')
  const draw = async () => {
    await img.evaluate((i) => i.decode())
    await img.scrollIntoViewIfNeeded()
    const { x, y, width: w, height: h } = await img.boundingBox()
    await p.mouse.move(x + w * 0.28, y + h * 0.38)
    await p.mouse.down()
    await p.mouse.move(x + w * 0.72, y + h * 0.62, { steps: 5 })
    await p.mouse.up()
    await p.locator('.areaCanvas span').first().waitFor()
  }
  await draw()
  await shot('redact')
  await click('Next page')
  await img.evaluate((i) => i.decode())
  await click('Undo')
  assert.equal(await p.locator('.areaCanvas span').count(), 0)
  await p.setViewportSize({ width: 390, height: 840 })
  await draw()
  await fit()
  await shot('mobile')
  await p.getByLabel('I checked the masks and all pages for private details.').check()
  const masked = await download()
  assert.deepEqual(Object.keys(masked), ['redacted-001.pdf', 'redacted-002.pdf'])
  for (const data of Object.values(masked)) {
    const doc = await PDFDocument.load(data, { updateMetadata: false })
    assert.equal(doc.getPageCount(), 2)
    assert.equal(doc.getTitle(), undefined)
    assert(!doc.catalog.has(PDFName.of('Names')))
    assert.equal(text(data).trim(), '')
    assert(!Buffer.from(data).includes('PrivateTest'))
    for (const page of doc.getPages()) assert(!page.node.Annots()?.size())
    for (const n of [1, 2]) {
      const pixels = execFileSync(
        'pdftoppm',
        ['-f', String(n), '-l', String(n), '-scale-to', '400', '-gray', '-'],
        { input: data },
      )
      const body = pixels.subarray(-160000)
      assert.equal(body.length, 160000)
      let outside = 0
      for (let y = 0; y < 400; y++)
        for (let x = 0; x < 400; x++) {
          const pixel = body[y * 400 + x]
          if (x >= 115 && x < 285 && y >= 155 && y < 245) assert.equal(pixel, 0)
          if ((x < 90 || x > 310 || y < 100 || y > 300) && pixel < 100) outside++
        }
      assert(outside > 10)
    }
  }
  assert.deepEqual(checks, ['pdfbill', 'pdfform', 'pdfmask'])
  assert.deepEqual(errors, [])
  console.log(
    'PASS privacy, rotated pages, attachment removal, solid pixels, ZIP, three batches and no checkout',
  )
} finally {
  await browser.close()
}
