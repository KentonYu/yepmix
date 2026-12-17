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
      /Casey|PrivateName|CaseID|secrettext|customer|recipient/i.test(r.url())
    )
      errors.push('unexpected URL')
    if (r.method() === 'GET') return
    if (!['/api/payments/access', '/api/payments/status'].includes(url.pathname))
      return errors.push(url.pathname)
    const body = r.postDataJSON()
    if (
      Object.keys(body).sort().join() !== 'batch,plan,tool' ||
      body.tool !== 'pdfstamp' ||
      !/^[0-9a-f-]{36}$/.test(body.batch)
    )
      errors.push('unexpected access data')
    if (url.pathname.endsWith('/access')) checks.push(body.batch)
  })
  const shot = async (n) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/pdf-' + n + '.png', fullPage: true })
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
  const uri = base + '/batch-pdf-watermark'
  await p.goto(uri, { waitUntil: 'networkidle' })
  await left(3)
  await shot('start')
  await click('Try a sample')
  await ready()
  await shot('sample')
  await fit()
  await click('Next page')
  await ready()
  const sample = await download()
  assert.match(text(sample['002-Quote-1042-marked.pdf']), /DOC-000003/)
  assert.match(text(sample['001-Quote-1041-marked.pdf']), /66\.00/)
  assert.equal(checks.length, 0)
  await left(3)
  await click('Start over')
  const upload = (files) => p.locator('input[type=file]').setInputFiles(files)
  const file = async (n, form = false) => {
    const doc = await PDFDocument.create()
    for (let i = 0; i < n; i++) {
      const page = doc.addPage([430, 630])
      page.setCropBox(15, 15, 400, 600)
      page.setRotation(degrees(i * 90))
      page.drawText('Casey ' + i, { x: 80, y: 450, size: 20 })
    }
    if (form) doc.getForm().createTextField('CaseID')
    return {
      name: 'PrivateName.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save()),
    }
  }
  await upload([await file(1, true)])
  await p.getByRole('alert').filter({ hasText: 'unsigned' }).waitFor()
  await upload([await file(4), await file(1)])
  await ready()
  await p.getByLabel('Prefix', { exact: true }).fill('CaseID-')
  await p.getByLabel('Start at').fill('98')
  await choose('Digits', '4')
  await p.getByLabel('Watermark text').fill('secrettext')
  await ready()
  await p
    .getByRole('button', { name: /Move down/ })
    .first()
    .click()
  await ready()
  await p.locator('.stampFile small').first().filter({ hasText: 'CaseID-0098' }).waitFor()
  await shot('reordered')
  const results = await download()
  assert.equal(Object.keys(results).length, 3)
  const one = results['001-PrivateName-marked.pdf']
  const four = results['002-PrivateName-marked.pdf']
  assert.match(text(one), /CaseID-0098/)
  assert.match(Buffer.from(results['index.csv']).toString(), /4,CaseID-0099,CaseID-0102/)
  const strings = text(four).split('\f')
  for (const [i, label] of ['0099', '0100', '0101', '0102'].entries()) {
    assert.ok(strings[i].includes('CaseID-' + label), strings[i])
    assert.match(strings[i], /Casey/)
  }
  if (process.env.YM_SHOTS) await writeFile(process.env.YM_SHOTS + '/pdf-rotated.pdf', four)
  await left(2)
  await download()
  await left(2)
  assert.equal(checks.length, 1)
  console.log(
    'PASS sample, form rejection, original text and stamps, identical names, file order, CSV index and repeat billing',
  )
  await p.getByLabel('Restart for each file').check()
  await ready()
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 820 })
    await fit()
    if (width === 390) await shot('mobile')
  }
  await click('Zoom in')
  await fit()
  await click('Zoom out')
  const restarted = await download()
  assert.match(text(restarted['002-PrivateName-marked.pdf']), /CaseID-0098/)
  await left(1)
  await p
    .getByRole('button', { name: /Remove PrivateName/ })
    .first()
    .click()
  await choose('Numbering', 'No numbering')
  await p.getByLabel('Watermark text').fill('')
  await p.getByRole('alert').filter({ hasText: 'Enter a watermark' }).waitFor()
  assert.ok(await role('button', 'Download PDF').isDisabled())
  await p.getByLabel('Watermark text').fill('社外秘')
  await ready()
  const only = await download('Download PDF')
  assert.doesNotMatch(text(only), /CaseID/)
  assert.equal((await PDFDocument.load(only)).getPageCount(), 4)
  await left(0)
  await choose('Numbering', 'Page numbers')
  await ready()
  await click('Download PDF')
  await role('button', 'Pay $1.00').waitFor()
  await click('Back to preview')
  await ready()
  assert.equal(checks.length, 4)
  assert.deepEqual(errors, [])
  console.log(
    'PASS restart, mobile, watermark-only, empty output prevention, paywall and request privacy',
  )
} catch (e) {
  console.error(
    await browser
      .contexts()[0]
      ?.pages()[0]
      ?.locator('main')
      .innerText()
      .then((s) => s.slice(0, 670)),
  )
  throw e
} finally {
  await browser.close()
}
