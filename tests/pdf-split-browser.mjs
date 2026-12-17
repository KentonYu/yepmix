import { chromium } from 'playwright'
import { PDFDocument, degrees } from 'pdf-lib'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 940 } })
  p.setDefaultTimeout(live ? 30000 : 10000)
  const checks = [],
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160))
  })
  p.on('request', (r) => {
    if (/^(blob:|data:)/.test(r.url())) return
    const url = new URL(r.url())
    if (
      url.origin !== base ||
      /INV-104|ACME|INV-00|PO-00|Casey|PrivateName|CaseID|secrettext|customer|recipient/i.test(
        r.url(),
      )
    )
      errors.push('unexpected URL')
    if (r.method() === 'GET') return
    if (!['/api/payments/access', '/api/payments/status'].includes(url.pathname))
      return errors.push(url.pathname)
    const body = r.postDataJSON()
    if (
      Object.keys(body).sort().join() !== 'batch,plan,tool' ||
      body.tool !== 'pdfsplit' ||
      !/^[0-9a-f-]{36}$/.test(body.batch)
    )
      errors.push('unexpected access data')
    if (url.pathname.endsWith('/access')) checks.push(body.batch)
  })
  const shot = async (n) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/cut-' + n + '.png', fullPage: true })
  }
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const role = (kind, name) => p.getByRole(kind, { name, exact: typeof name === 'string' })
  const click = (name) => role('button', name).click()
  const choose = async (key, val) => {
    await role('combobox', key).click()
    await role('option', val).click()
  }

  const ready = async () => {
    await p.locator('.stampPaper img').waitFor()
    await p.locator('.stampPaper img').evaluate((img) => img.decode())
  }
  const left = (n) =>
    p
      .locator('.exportMeter strong')
      .filter({ hasText: n + ' / 3' })
      .waitFor()
  const download = async (name = 'Download ZIP') => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(name)])
    const bytes = await readFile(await d.path())
    return name === 'Download ZIP' ? unzipSync(bytes) : bytes
  }
  const text = (input) =>
    execFileSync('pdftotext', ['-layout', '-', '-'], { input, encoding: 'utf8' })

  await p.goto(base + '/split-rename-pdf', { waitUntil: 'networkidle' })
  await left(3)
  await shot('start')
  const outputs = p.locator('.cutList button')
  const names = () => p.locator('.cutList b').allTextContents()
  const upload = (files) => p.locator('input[type=file]').setInputFiles(files)
  await click('Try a sample')
  await ready()
  await shot('sample')
  assert.deepEqual(await names(), ['INV-1041.pdf', 'INV-1042.pdf', 'INV-1043.pdf'])
  const sample = await download()
  assert.equal((await PDFDocument.load(sample['INV-1041.pdf'])).getPageCount(), 2)
  assert.match(text(sample['INV-1041.pdf']), /Shipping/)
  assert.doesNotMatch(text(sample['INV-1041.pdf']), /INV-1042/)
  await left(3)
  assert.equal(checks.length, 0)
  await click('Start over')
  const file = async (list) => {
    const doc = await PDFDocument.create()
    for (const [i, value] of list.entries()) {
      const page = doc.addPage([420, 620])
      if (value) {
        page.drawText('Invoice No: ' + value, { x: 50, y: 500, size: 15 })
        page.drawText('Order # PO-00' + i, { x: 50, y: 450, size: 12 })
        page.drawText('Customer: Casey Park', { x: 50, y: 400, size: 12 })
        page.drawText('Detail ' + i, { x: 50, y: 340, size: 12 })
      } else page.drawRectangle({ x: 50, y: 250, width: 90, height: 45 })
      if (i === 1) page.setRotation(degrees(90))
    }
    return {
      name: 'PrivateName.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save()),
    }
  }
  const a = await file(['INV-001', 'INV-001', 'INV-002', '']),
    b = await file(['INV-001'])
  await upload([a, b])
  await ready()
  assert.deepEqual(await names(), [
    'INV-001.pdf',
    'INV-002.pdf',
    'PrivateName-p004.pdf',
    'INV-001 (2).pdf',
  ])
  await shot('missing')
  await click('Review')
  assert.equal(await outputs.count(), 1)
  await p.getByLabel('Output name').fill('scan-004')
  await click('Next page')
  await ready()
  await p.getByLabel('Prefix', { exact: true }).fill('ACME-')
  const parts = await download()
  const index = Buffer.from(parts['index.csv']).toString()
  assert.match(index, /PrivateName.pdf,1,2,ACME-INV-001.pdf/)
  assert.match(index, /PrivateName.pdf,4,4,scan-004.pdf/)
  assert.ok(parts['ACME-INV-001 (2).pdf'])
  const first = parts['ACME-INV-001.pdf']
  assert.equal((await PDFDocument.load(first)).getPage(1).getRotation().angle, 90)
  assert.match(text(first), /Detail 1/)
  assert.doesNotMatch(text(first), /Detail 2/)
  assert.match(text(parts['ACME-INV-002.pdf']), /Detail 2/)
  assert.equal(Object.keys(parts).length, 5)
  await left(2)
  await download()
  await left(2)
  assert.equal(checks.length, 1)
  console.log(
    'PASS invoice grouping, independent sources, scans, manual names, collisions, page rotation, CSV and repeated downloads',
  )
  await choose('Split method', 'Rename only')
  await choose('Name files by', 'Order number')
  const original = await download()
  assert.deepEqual(Buffer.from(original['ACME-PO-000.pdf']), a.buffer)
  assert.deepEqual(Buffer.from(original['ACME-PO-000 (2).pdf']), b.buffer)
  await left(1)
  await choose('Split method', 'Every N pages')
  await p.getByLabel('Pages per file').fill('0')
  await p.getByRole('alert').filter({ hasText: '1,000 pages per file' }).waitFor()
  assert.ok(await role('button', 'Download ZIP').isDisabled())
  await p.getByLabel('Pages per file').fill('3')
  await choose('Name files by', 'Text after label')
  await p.getByLabel('Label in PDF').fill('Customer:')
  await outputs.first().click()
  await click('Next page')
  await ready()
  await p.getByLabel('Start a file on this page').check()
  assert.equal(await outputs.count(), 4)
  await p.getByLabel('Start a file on this page').uncheck()
  assert.equal(await outputs.count(), 3)
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 850 })
    await fit()
    if (width === 390) await shot('mobile')
  }
  const custom = await download()
  assert.equal((await PDFDocument.load(custom['ACME-Casey Park.pdf'])).getPageCount(), 3)
  await left(0)
  await p.getByLabel('Prefix', { exact: true }).fill('Q1-')
  await click('Download ZIP')
  await role('button', 'Pay $1.00').waitFor()
  await click('Back to preview')
  assert.ok((await names())[0].startsWith('Q1-'))
  assert.deepEqual(errors, [])
  assert.equal(checks.length, 4)
  await outputs.last().click()
  await p.getByLabel('Output name').fill('Keep-this')
  await outputs.first().click()
  await click('Remove PrivateName.pdf')
  assert.deepEqual(await names(), ['Keep-this.pdf'])
  await ready()
  await fit()
  console.log(
    'PASS byte-identical rename, order numbers, fixed intervals, custom labels, manual boundaries, mobile, paywall and privacy',
  )
} catch (e) {
  console.log(
    await browser
      .contexts()[0]
      ?.pages()[0]
      ?.locator('main')
      .innerText()
      .then((s) => s.slice(0, 900)),
  )
  throw e
} finally {
  await browser.close()
}
