import { chromium } from 'playwright'
import { PDFDocument } from 'pdf-lib'
import { utils, write } from '@e965/xlsx'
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
    if (url.origin !== base || /Casey|Maple|04101|customer|recipient/i.test(r.url()))
      errors.push('unexpected URL')
    if (r.method() === 'GET') return
    if (!['/api/payments/access', '/api/payments/status'].includes(url.pathname))
      return errors.push(url.pathname)
    const body = r.postDataJSON()
    if (
      Object.keys(body).sort().join() !== 'batch,plan,tool' ||
      body.tool !== 'packing' ||
      !/^[0-9a-f-]{36}$/.test(body.batch)
    )
      errors.push('unexpected access data')
    if (url.pathname.endsWith('/access')) checks.push(body.batch)
  })
  const shot = async (n) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/pack-' + n + '.png', fullPage: true })
  }
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const role = (kind, name) => p.getByRole(kind, { name, exact: typeof name === 'string' })
  const click = (name) => role('button', name).click()
  const choose = async (key, val) => {
    await role('combobox', key).click()
    await role('option', val).click()
  }
  const ready = () => p.locator('.mailPreview svg').first().waitFor()
  const left = (n) =>
    p
      .locator('.exportMeter strong')
      .filter({ hasText: n + ' / 3' })
      .waitFor()
  const download = async (name = 'Download PDF') => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(name)])
    const path = await d.path()
    const bytes = await readFile(path)
    if (name !== 'Download PDF') return bytes.toString()
    const pdf = await PDFDocument.load(bytes)
    const text = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' })
    if (process.env.YM_SHOTS)
      await writeFile(process.env.YM_SHOTS + '/pack-' + d.suggestedFilename(), bytes)
    return { pdf, text }
  }
  const upload = (name, buffer) =>
    p.locator('input[type=file]').setInputFiles({
      name,
      mimeType: name.endsWith('xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv',
      buffer,
    })
  await p.goto(base + '/packing-slip-generator', { waitUntil: 'networkidle' })
  await left(3)
  await shot('start')
  const template = await download('Download template')
  assert.match(template, /04101/)
  await click('Try a sample')
  await ready()
  await shot('editor')
  const sample = await download()
  assert.match(sample.text, /04101/)

  assert.equal(sample.pdf.getPageCount(), 4)
  assert.doesNotMatch(sample.text.split('\f')[0], /Casey|04101/)
  assert.equal(checks.length, 0)
  await click('Start over')
  const rows = [
    [
      'Name',
      'Shipping Name',
      'Shipping Address1',
      'Shipping Zip',
      'Lineitem quantity',
      'Lineitem name',
      'Lineitem sku',
      'Financial Status',
      'Cancelled at',
      'Lineitem price',
      'Fulfillment Status',
    ],
    ['#0001', 'Casey', '18 Maple', '04101', '2', 'Tote', 'SK1', 'paid', '', '99.95', 'unfulfilled'],
    ['#0002', 'Blake', '5 Main', '10001', '3', 'Tote', 'SK1', 'paid', '', '99.95', 'unfulfilled'],
    ['#0001', '', '', '', '1', 'Book', 'SK2', '', '', '29.50', ''],
    ['#0003', 'Alex', '', '', '1', 'Void', 'SK3', 'refunded', '', '', ''],
    ['#0004', 'Alex', '', '', '1', 'Void', 'SK3', 'paid', '2025-01-01', '', ''],
    ['#0005', 'Alex', '', '', '1', 'Void', 'SK3', 'paid', '', '', 'partial'],
  ]
  const input = Buffer.from(rows.map((r) => r.join(',')).join('\n'))
  await upload('customer.csv', input)
  await ready()
  assert.match(await p.locator('.mailCounts').innerText(), /Units · 6/)
  assert.match(await p.locator('.mailWarning').innerText(), /Orders skipped · 3/)
  await p.getByLabel('Store name').fill('Elm Studio')
  await p.getByLabel('Note on each slip').fill('Thank you!')
  await ready()
  await click('Next page')
  await p.locator('.mailPreview').filter({ hasText: 'Casey' }).waitFor()
  await shot('slip')
  await click('Zoom in')
  await p.locator('.packLarge').waitFor()
  await p.setViewportSize({ width: 320, height: 800 })
  await fit()
  assert.ok(await p.locator('.packLarge').evaluate((e) => e.scrollWidth > e.clientWidth))
  await click('Zoom out')
  await p.setViewportSize({ width: 1366, height: 940 })
  const slips = await download()
  assert.deepEqual(slips.pdf.getPage(0).getSize(), { width: 612, height: 792 })
  assert.equal(slips.pdf.getPageCount(), 3)
  const [list, first, second] = slips.text.split('\f')
  assert.match(list, /Tote\s+5/)
  assert.doesNotMatch(list, /Casey|Blake|10001|Thank you/)
  assert.match(first, /Casey/)
  assert.match(first, /Book/)
  assert.match(first, /04101/)
  assert.match(first, /Thank you!/)
  assert.match(first, /Elm Studio/)
  assert.doesNotMatch(second, /Casey|Book/)
  assert.doesNotMatch(slips.text, /Void|99\.95|29\.50|Alex/)
  await left(2)
  const pick = await download('Download pick list CSV')
  assert.match(pick, /SK1,Tote,,5/)
  assert.match(pick, /SK2,Book,,1/)
  assert.doesNotMatch(pick, /Casey|Blake|Maple/)
  await left(2)
  assert.equal(checks.length, 1)
  console.log(
    'PASS Shopify status filter, merged orders, pick list totals, PDF privacy, one batch for both formats',
  )
  await choose('Documents', 'Packing slips')
  await choose('Paper size', '4 × 6 in')
  await p.getByLabel('Include shipping details').uncheck()
  await ready()
  const thermal = await download()
  assert.equal(thermal.pdf.getPageCount(), 2)
  assert.deepEqual(thermal.pdf.getPage(0).getSize(), { width: 288, height: 432 })
  assert.doesNotMatch(thermal.text, /Maple|Casey|Blake|Pick list/)
  await left(2)
  await click('Start over')
  const book = utils.book_new()
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['Order', 'SKU', 'Qty'],
      ['1', 'A', '-1'],
    ]),
    'Invalid',
  )
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['Code', 'Item', 'Qty', 'SKU'],
      ...Array.from({ length: 45 }, (_, i) => ['0020', 'Product ' + i, 1, 'A' + i]),
    ]),
    'Stock',
  )
  await upload('orders.xlsx', write(book, { type: 'buffer', bookType: 'xlsx' }))
  await p.getByRole('alert').filter({ hasText: 'whole quantity' }).waitFor()
  assert.ok(await role('button', 'Download PDF').isDisabled())
  await choose('Sheet', 'Stock')
  await choose('Order number', 'Code')
  await choose('Paper size', 'A4')
  await ready()
  await p.locator('.mailSettings summary').click()
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 860 })
    await fit()
    if (width === 390) await shot('mobile')
  }
  const multi = await download()
  assert.deepEqual(Object.values(multi.pdf.getPage(0).getSize()).map(Math.round), [595, 842])
  assert.ok(multi.pdf.getPageCount() >= 4)
  assert.equal(multi.text.match(/Product \d+/g).length, 90)
  assert.match(multi.text, /0020/)
  await left(1)
  await choose('Documents', 'Pick list')
  await ready()
  await download()
  await left(1)
  for (const name of ['Third', 'Fourth']) {
    await click('Start over')
    await upload('orders.csv', Buffer.from(input.toString().replace('Casey', name)))
    if (name === 'Third') await ready()
  }
  await left(0)
  await p.locator('.resultLock .btn').click()
  await role('button', 'Pay $1.00').waitFor()
  await click('Back to preview')
  await p.locator('.resultLock .btn').waitFor()
  assert.equal(checks.length, 5)
  assert.equal(checks[3], checks[4])
  assert.deepEqual(errors, [])
  console.log(
    'PASS XLSX sheet, validation, manual columns, 4x6 slips, A4 pagination, mobile and paywall',
  )
} finally {
  await browser.close()
}
