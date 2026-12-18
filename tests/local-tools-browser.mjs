import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { read, utils, write } from '@e965/xlsx'
import { PDFDocument } from 'pdf-lib'
import { unzipSync } from 'fflate'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
const p = await browser.newPage({ viewport: { width: 1280, height: 850 } })
p.setDefaultTimeout(30000)
const errors = []
const ocr = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  const url = new URL(r.url())
  if (url.protocol === 'blob:' || url.protocol === 'data:') return
  if (url.origin !== base) errors.push(url.origin)
  if (url.pathname.startsWith('/ocr/')) ocr.push(url.pathname)
  if (r.method() === 'POST') {
    if (!/^\/api\/payments\/(access|status)$/.test(url.pathname)) errors.push(url.pathname)
    else if (Object.keys(r.postDataJSON()).sort().join() !== 'batch,plan,tool')
      errors.push('unexpected payload')
  }
})
const meter = (n) =>
  p
    .locator('.exportMeter strong')
    .filter({ hasText: n + ' / 3' })
    .waitFor()
const screenshot = async (name) => {
  if (process.env.SCREEN_DIR)
    await p.screenshot({ path: process.env.SCREEN_DIR + '/' + name + '.png' })
}
async function visit(slug, sample = true) {
  await p.goto(base + '/' + slug)
  await p.locator('#root[data-ready]').waitFor()
  if (sample) await p.getByRole('button', { name: 'Try a sample', exact: true }).click()
}
async function save(btn) {
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator(btn).click()])
  assert.equal(await dl.failure(), null)
  return readFile(await dl.path())
}
async function preview(pdf = true) {
  await p.locator(pdf ? '.batchPrepare' : '.reports fieldset .btn').click()
  const ok = p
    .locator(pdf ? '.batchPaper img, .pdfBatch textarea' : '.reportScroll tbody tr')
    .first()
  await ok.or(p.locator('.redError').first()).first().waitFor({ timeout: 60000 })
  assert.equal(
    await p.locator('.redError').count(),
    0,
    await p
      .locator('.redError')
      .allTextContents()
      .then((v) => v.join()),
  )
  await ok.waitFor()
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url())
}
const tables = (bytes) => {
  const b = read(bytes)
  assert.equal(b.SheetNames.length, 2)
  return b.SheetNames.map((k) => utils.sheet_to_json(b.Sheets[k], { header: 1 }))
}
const exportBtn = '.reportAnchor .btn'
const finance = [
  'accounts-receivable-aging',
  'bank-transaction-categorizer',
  'duplicate-payment-finder',
]
const pdf = [
  'merge-organize-pdf',
  'compress-scanned-pdf',
  'images-to-pdf',
  'pdf-to-images',
  'compare-pdf-files',
  'pdf-to-text-ocr',
]
try {
  for (const [i, slug] of finance.entries()) {
    await visit(slug)
    await preview(false)
    assert.equal(await p.locator('.reportTabs button').count(), 2)
    await p.locator('.reportTabs button').last().click()
    await screenshot(slug)
    const [s, d] = tables(await save(exportBtn))
    assert.equal(d.length, i === 2 ? 4 : 5)
    if (i === 0) {
      assert.equal(s[1].at(-1), 640.3)
      assert.equal(s[2].at(-1), 700)
      assert.ok(d[1].includes('0042'))
    } else if (i === 1) {
      assert.ok(d[1].includes('Software'))
      assert.ok(d[4].includes('Uncategorized'))
    } else {
      assert.equal(s.length, 3)
      assert.match(s[1][7], /Repeated invoice/)
    }
    await meter(3)
    console.log('PASS', slug)
  }
  let scans
  for (const [i, slug] of pdf.entries()) {
    await visit(slug)
    await p.locator('.batchSource').first().waitFor()
    if (!i) {
      await p.locator('.pageRange').first().fill('3')
      await p.locator('.batchPrepare').click()
      await p.locator('.redError').waitFor()
      await p.locator('.pageRange').first().fill('2, 1')
      await p.getByRole('button', { name: 'Rotate 1' }).click()
    }
    await preview()
    await screenshot(slug)
    const b = await save('.batchDownload')
    if (i === 1 || i === 3) {
      const entries = Object.values(unzipSync(b))
      assert.equal(entries.length, i === 1 ? 2 : 3)
      for (const bytes of entries) {
        if (i === 1) assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1)
        else assert.deepEqual(Array.from(bytes.slice(0, 3)), [255, 216, 255])
      }
    } else if (i === 5) {
      assert.match(b.toString(), /Quote/)
      assert.match(b.toString(), /Linen journal/)
      assert.equal(ocr.length, 0)
    } else {
      const doc = await PDFDocument.load(b)
      assert.equal(doc.getPageCount(), i === 0 ? 3 : 2)
      if (!i)
        assert.deepEqual(
          doc.getPages().map((a) => a.getRotation().angle),
          [90, 90, 0],
        )
      if (i === 2) scans = b
      if (i === 4) {
        await p.getByRole('button', { name: 'Next page', exact: true }).click()
        await p.getByText('Removed page', { exact: true }).waitFor()
      }
    }
    await meter(3)
    console.log('PASS', slug)
  }
  await visit('pdf-to-text-ocr', false)
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: scans })
  await preview()
  assert.ok(ocr.length)
  const txt = (await save('.batchDownload')).toString()
  assert.match(txt, /Studio/)
  assert.match(txt, /Delivery/)
  await meter(2)
  await save('.batchDownload')
  await meter(2)
  console.log('PASS local OCR and repeat export')
  await visit(finance[1], false)
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'local.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Description,Amount,Currency\nFedEx,-99.95,EUR\nShopify,120.40,EUR'),
    })
  await preview(false)
  const [, d] = tables(await save(exportBtn))
  assert.equal(d[1][5], -99.95)
  assert.equal(d[2][5], 120.4)
  await meter(1)
  console.log('PASS custom CSV and shared allowance')
  await visit(pdf[3], false)
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: scans })
  await preview()
  const jpg = unzipSync(await save('.batchDownload'))
  assert.equal(Object.keys(jpg).length, 2)
  await meter(0)
  await p.getByRole('combobox', { name: 'Format', exact: true }).click()
  await p.getByRole('option', { name: /^png$/i }).click()
  await preview()
  const png = unzipSync(await save('.batchDownload'))
  assert.deepEqual([...Object.values(png)[0].slice(0, 4)], [137, 80, 78, 71])
  await meter(0)
  console.log('PASS JPG/PNG ZIP after last credit')
  await visit(finance[0], false)
  const book = utils.book_new()
  const sheet = utils.aoa_to_sheet([
    ['Customer', 'Invoice', 'Due Date', 'Balance'],
    ['Test', '027', new Date(2024, 1, 29), 55.25],
  ])
  sheet.C2.z = 'd mmm yyyy'
  utils.book_append_sheet(book, sheet, 'Test')
  await p
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'dates.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: write(book, { type: 'buffer', bookType: 'xlsx' }),
    })
  await p.locator('.reports input[type=date]').fill('2024-03-31')
  await p.locator('.reports fieldset .btn').click()
  await p.locator('.resultLock .btn').waitFor()
  assert.equal(await p.locator('.reportTabs button').count(), 0)
  await p.locator('.resultLock .btn').click()
  await p.locator('dialog[open]').waitFor()
  await p.getByRole('button', { name: 'Back to preview' }).click()
  await p.locator('.resultLock .btn').waitFor()
  // Check the date conversion separately with a fresh visitor.
  const fresh = await browser.newPage()
  await fresh.goto(base + '/' + finance[0])
  await fresh
    .locator('input[type=file]')
    .first()
    .setInputFiles({
      name: 'dates.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: write(book, { type: 'buffer', bookType: 'xlsx' }),
    })
  await fresh.locator('.reports input[type=date]').fill('2024-03-31')
  await fresh.locator('.reports fieldset .btn').click()
  await fresh.locator('.reportTabs button').last().click()
  const cells = await fresh
    .locator('.reportScroll tbody tr')
    .first()
    .locator('td')
    .allTextContents()
  assert.ok(
    cells.includes('2024-02-29') && cells.includes('31') && cells.includes('31–60'),
    JSON.stringify(cells),
  )
  await fresh.close()
  console.log('PASS Excel leap day and paywall, no checkout')
  await p.setViewportSize({ width: 320, height: 740 })
  for (const [i, lang] of ['', 'de/', 'fr/', 'ja/', 'es/'].entries()) {
    for (const slug of [finance[i % 3], pdf[i]]) {
      await visit(lang + slug, false)
      await p.locator('.drop .link').first().click()
      await preview(pdf.includes(slug))
      await screenshot('mobile-' + slug)
    }
  }
  assert.deepEqual(errors, [])
  console.log('PASS mobile reports, no external transfers or page errors')
} catch (e) {
  console.error(p.url(), await p.locator('.redError').allTextContents(), errors)
  await screenshot('last-error')
  throw e
} finally {
  await browser.close()
}
