import { chromium } from 'playwright'
import { PDFDocument } from 'pdf-lib'
import { read, utils } from '@e965/xlsx'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 960 } })
  p.setDefaultTimeout(live ? 30000 : 8000)
  const errors = [],
    checks = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^(blob:|data:)/.test(r.url())) return
    if (new URL(r.url()).origin !== base || /SecretCo|secret.pdf/.test(r.url()))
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
      await p.screenshot({ path: process.env.YM_SHOTS + '/fin-' + n + '.png', fullPage: true })
  }
  const fit = async () =>
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const download = async (csv = false) => {
    const [d] = await Promise.all([
      p.waitForEvent('download'),
      click(csv ? 'Download CSV' : 'Download Excel'),
    ])
    const bytes = await readFile(await d.path())
    if (csv) return bytes.toString()
    const book = read(bytes, { type: 'buffer' })
    return utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, defval: '' })
  }
  const draw = async (x1, y1, x2, y2) => {
    const img = p.locator('.areaCanvas img')
    await img.evaluate((i) => i.decode())
    await img.scrollIntoViewIfNeeded()
    const { x, y, width: w, height: h } = await img.boundingBox()
    await p.mouse.move(x + x1 * w, y + y1 * h)
    await p.mouse.down()
    await p.mouse.move(x + x2 * w, y + y2 * h, { steps: 5 })
    await p.mouse.up()
    await p.locator('.areaCanvas .current').waitFor()
  }
  const open = async (slug) => p.goto(base + '/' + slug, { waitUntil: 'networkidle' })
  const fixture = async (pages) => {
    const doc = await PDFDocument.create()
    for (const rows of pages) {
      const page = doc.addPage([550, 540])
      rows.forEach((r, n) =>
        r.forEach((s, j) => {
          if (s) page.drawText(s, { x: [30, 155, 335, 450][j], y: 460 - n * 44, size: 12 })
        }),
      )
    }
    return {
      name: 'secret.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save()),
    }
  }
  const upload = async (pages) => p.locator('input[type=file]').setInputFiles(await fixture(pages))
  await open('invoice-to-excel')
  await click('Try a sample')
  await p.locator('.stampPaper img').waitFor()
  await shot('invoice')
  const invoices = await download()
  assert.deepEqual(invoices[1], [
    'Studio North',
    'INV-001',
    '2026-04-01',
    'USD',
    1200,
    60,
    1260,
    'invoice-1.pdf',
    1,
  ])
  assert.equal(invoices[2][6], 84)
  await p.getByLabel('Total', { exact: true }).fill('55')
  await click('Next warning')
  await p.getByLabel('Total', { exact: true }).fill('1260.00')
  await role('button', 'Next warning').waitFor({ state: 'hidden' })
  await click('Start over')
  await choose('Extraction method', 'Select area')
  const pages = [
    [
      ['SecretCo'],
      ['Invoice # 00015'],
      ['Date: 01/05/26'],
      ['Subtotal: EUR 150.00'],
      ['VAT: 30.00'],
      ['Total: EUR 180.00'],
    ],
  ]
  await upload(pages)
  await choose('Select a field', 'Supplier')
  await draw(0.035, 0.09, 0.28, 0.18)
  await p.getByLabel('Template name').fill('Vendor A')
  await click('Save template')
  await role('button', 'Saved').waitFor()
  await shot('template')
  await p.reload({ waitUntil: 'networkidle' })
  assert(!(await p.evaluate(() => JSON.stringify(localStorage).includes('SecretCo'))))
  await choose('Extraction method', 'Vendor A')
  await upload(pages)
  await click('Extract from selection')
  await p.locator('.financeFields').waitFor()
  assert.deepEqual((await download())[1], [
    'SecretCo',
    '00015',
    '01/05/26',
    'EUR',
    150,
    30,
    180,
    'secret.pdf',
    1,
  ])
  await click('Start over')
  await click('Delete template')
  assert.equal(await role('combobox', 'Extraction method').innerText(), 'Automatic')
  await open('bank-statement-to-excel')
  await click('Try a sample')
  await p.locator('.stampPaper img').waitFor()
  await shot('bank')
  const bank = await download()
  assert.equal(bank.length, 7)
  assert.deepEqual(bank[2], ['2026-03-04', 'Office supplies', 25, '', 1475, 'bank-1.pdf', 1])
  assert.deepEqual(bank[4], ['2026-04-02', 'Transfer', '', 500, 1500, 'bank-2.pdf', 1])
  await click('Start over')
  await upload([
    [
      ['Date', 'Description', 'Amount', 'Balance'],
      ['05/01', 'SecretCo', '(5.40)', '100.00'],
    ],
    [['05/02', '=2+2', '55.00', '155.00']],
  ])
  await p.locator('.extractTable').waitFor()
  const csv = await download(true)
  assert.match(csv, /"05\/01","SecretCo","-5.4","100","secret.pdf","1"/)
  assert.match(csv, /"05\/02","'=2\+2","55","155","secret.pdf","2"/)
  await open('pdf-to-excel')
  await p.setViewportSize({ width: 390, height: 840 })
  await choose('Extraction method', 'Select area')
  await click('Try a sample')
  await draw(0.1, 0.78, 0.9, 0.9)
  await click('Extract from selection')
  await p.getByRole('alert').filter({ hasText: 'No aligned tables' }).waitFor()
  await p.locator('.areaCanvas .current').waitFor()
  await draw(0.54, 0.64, 0.03, 0.26)
  await fit()
  await shot('mobile')
  await click('Extract from selection')
  await p.locator('.extractTable').waitFor()
  await fit()
  const table = await download()
  assert.deepEqual(table[1], ['00001', 'Folder', 'March.pdf', 1])
  assert.equal(table.length, 13)
  assert.deepEqual(checks, ['invoices', 'bankpdf'])
  assert.deepEqual(errors, [])
  console.log(
    'PASS invoices, edited totals, template reload and delete, debit/credit, continuation, CSV protection, mobile crop, local privacy and batch allowance',
  )
} finally {
  await browser.close()
}
