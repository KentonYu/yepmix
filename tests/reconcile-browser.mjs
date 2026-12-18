import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { utils, read, write } from '@e965/xlsx'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
const p = await browser.newPage({ viewport: { width: 1250, height: 890 } })
p.setDefaultTimeout(20000)
const errors = [],
  requests = [],
  actions = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  if (!/^https?:/.test(r.url())) return
  const url = new URL(r.url())
  if (url.origin !== base || url.href.includes('CONFIDENTIAL')) errors.push(url.href)
  if (r.method() === 'POST') {
    const data = r.postData() || ''
    requests.push(data)
    actions.push(url.pathname.split('/').pop())
    if (Object.keys(JSON.parse(data)).sort().join(',') !== 'batch,plan,tool')
      errors.push('Unexpected payment fields')
    if (!url.pathname.startsWith('/api/payments/') || data.includes('CONFIDENTIAL'))
      errors.push(url.pathname)
  }
})
const meter = (n) =>
  p
    .locator('.exportMeter strong')
    .filter({ hasText: n + ' / 3' })
    .waitFor()
const click = (text) => p.getByRole('button', { name: text, exact: true }).click()
const rows = p.locator('.reconResults tbody tr')
async function download() {
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    p.locator('.reconResults .btn').click(),
  ])
  return read(await readFile(await dl.path()))
}
async function choose(label, option) {
  await p.getByRole('combobox', { name: label, exact: true }).click()
  await p.getByRole('option', { name: option, exact: true }).click()
}
async function fit() {
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url())
}
try {
  await p.goto(base + '/invoice-reconciliation')
  await meter(3)
  assert.ok(
    !(await p.evaluate(() =>
      performance.getEntriesByType('resource').some((e) => /worker-|xlsx-/i.test(e.name)),
    )),
  )
  const [template] = await Promise.all([
    p.waitForEvent('download'),
    p.locator('.ledgerTitle button').first().click(),
  ])
  assert.match(await readFile(await template.path(), 'utf8'), /Invoice,Total,Currency/)
  await click('Try a sample')
  await click('Match payments')
  await rows.first().waitFor()
  assert.equal(await rows.count(), 5)
  await p.locator('.reconFilters button').nth(2).click()
  assert.equal(await rows.count(), 1)
  assert.match(await rows.innerText(), /60\.00/)
  const demo = await download()
  assert.deepEqual(demo.SheetNames, ['Reconciliation', 'Exceptions', 'Payments'])
  assert.equal(demo.Sheets.Reconciliation.E3.v, 60)
  assert.equal(demo.Sheets.Reconciliation.E5.v, -5)
  assert.equal(demo.Sheets.Payments.E5.v, -10)
  await meter(3)
  assert.equal(requests.length, 0)
  await click('Start over')
  const book = utils.book_new()
  utils.book_append_sheet(book, utils.aoa_to_sheet([['Other'], ['Unused']]), 'Notes')
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['Invoice number', 'Total'],
      ['00043', 105.3],
      ['=1+2', 20],
      ['CONFIDENTIAL', 50],
    ]),
    'Bills',
  )
  const files = p.locator('.ledger input[type=file]')
  await files.first().setInputFiles({
    name: 'CONFIDENTIAL.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: write(book, { type: 'buffer', bookType: 'xlsx' }),
  })
  await choose('Invoices · Worksheet', 'Bills')
  const put = async (text) => {
    await files
      .last()
      .setInputFiles({ name: 'payments.csv', mimeType: 'text/csv', buffer: Buffer.from(text) })
    await p.getByRole('button', { name: 'Match payments' }).click()
  }
  await put('Reference,Amount,Payment ID\n00043,60,P01\n00043,60,P01')
  await p.getByRole('alert').filter({ hasText: 'unique payment IDs' }).waitFor()
  assert.equal(await rows.count(), 0)
  await put('Reference;Amount;Payment ID\n00043;60,00;P01\n00043;45,30;P02\n404;88,60;P03')
  await p.getByRole('alert').filter({ hasText: 'decimal separator' }).waitFor()
  await choose('Payments · Decimal separator', '1234,56')
  await click('Match payments')
  await rows.first().waitFor()
  await p.locator('.recon input[type=search]').fill('00043')
  assert.equal(await rows.count(), 1)
  assert.match(await rows.innerText(), /Paid in full/)
  const report = await download()
  const ws = report.Sheets.Reconciliation
  assert.equal(ws.A2.v, '00043')
  assert.equal(ws.E2.v, 0)
  assert.equal(ws.D2.v, 105.3)
  assert.equal(ws.A3.v, '=1+2')
  assert.equal(ws.A3.f, undefined)
  assert.equal(ws.A4.v, 'CONFIDENTIAL')
  assert.equal(ws.G5.v, 'Unmatched payment')
  assert.equal(report.Sheets.Exceptions.A2.v, '=1+2')
  await meter(2)
  await download()
  await meter(2)
  assert.equal(requests.length, 1)
  assert.equal(JSON.parse(requests[0]).tool, 'reconcile')
  await choose('Payments · Decimal separator', '1234.56')
  assert.equal(await rows.count(), 0)
  for (const lang of ['', '/de', '/fr', '/es', '/ja']) {
    await p.setViewportSize({ width: 320, height: 800 })
    await p.goto(base + lang + '/invoice-reconciliation')
    await meter(2)
    await fit()
    await p.locator('.reconBar .link').click()
    await fit()
    await p.locator('.reconBar .btn').click()
    await rows.first().waitFor()
    await fit()
    assert.equal(
      await p.locator('.reconScroll').evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
      lang,
    )
    if (!live) {
      const localized = await download()
      assert.equal(localized.SheetNames.length, 3)
      assert.equal(localized.Sheets[localized.SheetNames[0]].E3.v, 60)
    }
  }
  assert.equal(requests.length, 1)
  if (!live) {
    await p.goto(base + '/invoice-reconciliation')
    await meter(2)
    await files.first().setInputFiles({
      name: 'invoices.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Invoice,Total\nINV-007,42'),
    })
    await p.locator('.ledgerFile').first().waitFor()
    for (const paid of [38, 41, 42]) {
      await put('Invoice,Amount\nINV-007,' + paid)
      if (paid !== 42) {
        await rows.first().waitFor()
        await download()
        await meter(paid === 38 ? 1 : 0)
      }
    }
    await p.locator('.resultLock .btn').click()
    const pay = p.locator('dialog.exportPay')
    await pay.getByText('Pay $1.00', { exact: true }).waitFor()
    for (const price of ['$2.99', '$5.99']) assert.ok((await pay.innerText()).includes(price))
    await click('Back to preview')
    assert.equal(await rows.count(), 0)
    await p.locator('.resultLock .btn').waitFor()
    assert.deepEqual(actions, ['access', 'access', 'access', 'access', 'access', 'status'])
    assert.equal(JSON.parse(requests[3]).batch, JSON.parse(requests[4]).batch)
    assert.equal(JSON.parse(requests[3]).batch, JSON.parse(requests[5]).batch)
    console.log('PASS fourth batch shows current prices and preserves results without checkout')
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS samples, templates, multiple sheets, decimal separators, duplicate IDs, formula safety, XLSX tabs, repeat billing, privacy and 5 mobile locales',
  )
} finally {
  await browser.close()
}
