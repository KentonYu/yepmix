import { chromium } from 'playwright'
import { PDFDocument, PDFName, PDFDict } from 'pdf-lib'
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
      body.tool !== 'addresses' ||
      !/^[0-9a-f-]{36}$/.test(body.batch)
    )
      errors.push('unexpected access data')
    if (url.pathname.endsWith('/access')) checks.push(body.batch)
  })
  const shot = async (n) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/lbl-' + n + '.png', fullPage: true })
  }
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const role = (kind, name) => p.getByRole(kind, { name, exact: typeof name === 'string' })
  const click = (name) => role('button', name).click()
  const choose = async (key, val) => {
    await role('combobox', key).click()
    await role('option', val).click()
  }
  const ready = () => p.locator('.mailZoom b').first().waitFor()
  const left = (n) =>
    p
      .locator('.exportMeter strong')
      .filter({ hasText: n + ' / 3' })
      .waitFor()
  const download = async (name = 'Download PDF') => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(name)])
    const path = await d.path()
    const bytes = await readFile(path)
    if (name === 'Download template') return bytes.toString()
    const pdf = await PDFDocument.load(bytes)
    const text = execFileSync('pdftotext', ['-layout', path, '-'], { encoding: 'utf8' })
    if (process.env.YM_SHOTS)
      await writeFile(process.env.YM_SHOTS + '/lbl-' + d.suggestedFilename(), bytes)
    const bbox = execFileSync('pdftotext', ['-bbox', path, '-'], { encoding: 'utf8' })
    return { pdf, text, bbox }
  }
  const upload = (name, buffer) =>
    p.locator('input[type=file]').setInputFiles({
      name,
      mimeType: name.endsWith('xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv',
      buffer,
    })
  await p.goto(base + '/address-label-maker', { waitUntil: 'networkidle' })
  await left(3)
  await shot('start')
  const template = await download('Download template')
  assert.match(template, /04101/)
  await click('Try a sample')
  await ready()
  await shot('editor')
  const sample = await download()
  assert.match(sample.text, /04101/)
  assert.equal(sample.pdf.getPageCount(), 1)
  await click('Start over')
  await upload(
    'customer.csv',
    Buffer.from(
      template.trim() +
        '\r\nCasey Park,Elm Studio,18 Maple Lane,Portland,ME,04101,USA\r\n,,,,,,\r\n',
    ),
  )
  await ready()
  await p.getByLabel('Skip identical labels').check()
  await p.getByText('Duplicates skipped · 1').waitFor()
  await p.getByText('Blank rows skipped · 1').waitFor()
  await choose('First label', '30')
  await p.locator('.mailNav').filter({ hasText: '1 / 2' }).waitFor()
  await ready()
  assert.equal(await p.locator('.mailSlot').count(), 1)
  await click('Next page')
  assert.equal(await p.locator('.mailSlot').count(), 5)
  await click('Previous page')
  const alignment = await download('Free alignment sheet')
  assert.equal(alignment.pdf.getPageCount(), 1)
  assert.deepEqual(
    alignment.text.trim().split(/\s+/),
    Array.from({ length: 30 }, (_, i) => String(i + 1)),
  )
  await left(2)
  assert.equal(checks.length, 1)
  const merged = await download()
  assert.deepEqual(merged.pdf.getPage(0).getSize(), { width: 612, height: 792 })
  assert.equal(merged.pdf.getPageCount(), 2)
  assert.equal(merged.text.match(/Casey/g).length, 1)
  assert.match(merged.text.split('\f')[0], /04101/)
  assert.match(merged.text.split('\f')[1], /02108/)
  function assertLocation(name, x, y) {
    const tag = merged.bbox
      .split('>' + name + '</word>')[0]
      .split('<word ')
      .pop()
    const [left, top] = ['xMin', 'yMin'].map((attr) =>
      Number(tag.split(attr + '="')[1].split('"')[0]),
    )
    assert.ok(Math.abs(left - x) < 0.01 && top >= y + 6 && top < y + 40, tag)
  }
  assertLocation('Casey', 418.5, 684)
  assertLocation('Jordan', 22.5, 36)
  await left(2)
  await download()
  await left(2)
  assert.equal(checks.length, 1)
  console.log(
    'PASS free sample and alignment, partial sheet, two pages, ZIP zeros, duplicates and repeat',
  )
  await choose('Label stock', /^L7160/)
  await choose('Copies per row', '4')
  await ready()
  const a4 = await download()
  assert.equal(a4.pdf.getPageCount(), 2)
  assert.equal(a4.text.match(/Casey/g).length, 4)
  assert.deepEqual(Object.values(a4.pdf.getPage(0).getSize()).map(Math.round), [595, 842])
  await left(2)
  await p.getByLabel('Label layout').fill('{{Missing}}')
  await p.getByRole('alert').filter({ hasText: 'Unknown column' }).waitFor()
  assert.ok(await role('button', 'Download PDF').isDisabled())
  await p.getByLabel('Label layout').fill('a'.repeat(130) + ' {{Name}}')
  await p.getByRole('alert').filter({ hasText: 'Some labels do not fit' }).waitFor()
  assert.ok(await role('button', 'Download PDF').isDisabled())
  await click('Auto-fill')
  await ready()
  await click('Start over')
  const wb = utils.book_new()
  utils.book_append_sheet(wb, utils.aoa_to_sheet([['Name'], ['Ignored']]), 'Draft')
  const ws = utils.aoa_to_sheet([
    ['Name', 'Shipping Name', 'Shipping Address1', 'Shipping City', 'Shipping Zip'],
    ['Order 42', 'Élodie Blanc', '8 Rue Verte', 'Lyon', 1234],
    ['Order 43', '佐藤 春', '丸の内一丁目', '東京', ''],
  ])
  ws.E2.z = '00000'
  utils.book_append_sheet(wb, ws, 'Orders')
  await upload('orders.xlsx', write(wb, { type: 'buffer', bookType: 'xlsx' }))
  await ready()
  await choose('Sheet', 'Orders')
  await choose('Label stock', /^4 × 6/)
  await ready()
  await p.locator('.mailSettings summary').click()
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 860 })
    await fit()
    if (width === 390) await shot('mobile')
  }
  await p.locator('.mailWarning').filter({ hasText: 'Rows 3' }).waitFor()
  const roll = await download()
  assert.equal(roll.pdf.getPageCount(), 2)
  assert.deepEqual(roll.pdf.getPage(0).getSize(), { width: 288, height: 432 })
  assert.match(roll.text, /01234/)
  assert.match(roll.text, /Élodie Blanc/)
  assert.doesNotMatch(roll.text, /Ignored|Order 42/)
  assert.ok(
    roll.pdf.getPage(1).node.Resources().lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys()
      .length > 0,
  )
  await left(1)
  await choose('Copies per row', '2')
  await ready()
  await download()
  await left(1)
  assert.match(await p.locator('.mailZoom').innerText(), /Élodie/)
  for (const name of ['Third', 'Fourth']) {
    await click('Start over')
    await upload('input.csv', Buffer.from(template.replace('Casey', name)))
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
    'PASS A4 and 4x6 PDF, XLSX sheet selection, CJK rendering, fit errors, mobile, paywall and request privacy',
  )
} finally {
  await browser.close()
}
