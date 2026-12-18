import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
const p = await browser.newPage()
const errors = [],
  requests = []
p.setDefaultTimeout(live ? 25000 : 8000)
p.on('pageerror', (e) => errors.push(e.message))
await p.route('**/api/payments/*', (r) => {
  const req = r.request()
  const data = req.postDataJSON()
  assert.ok(['/api/payments/access', '/api/payments/status'].includes(new URL(req.url()).pathname))
  assert.deepEqual(Object.keys(data).sort(), ['batch', 'plan', 'tool'])
  assert.match(data.batch, /^[0-9a-f-]{36}$/)
  requests.push(data.tool)
  return r.continue()
})
const visit = async (path) => {
  await p.goto(base + '/' + path, { waitUntil: 'networkidle' })
}
const role = (type, name) => p.getByRole(type, { name, exact: typeof name === 'string' })
const click = (name) => role('button', name).click()
const choose = async (label, v) => {
  await role('combobox', label).click()
  await role('option', v).click()
}
const left = (n) =>
  p
    .locator('.exportMeter strong')
    .filter({ hasText: n + ' / 3' })
    .waitFor()
const download = async (action) => {
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    typeof action === 'string' ? click(action) : action(),
  ])
  return readFile(await dl.path())
}
const fit = async () =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p.url())
try {
  await visit('etsy-fee-calculator')
  await left(3)
  const profit = p.locator('.saleHero strong')
  assert.equal(await profit.innerText(), 'USD 66.10')
  await download('Download CSV')
  await left(3)
  await p.locator('.bulk summary').click()
  const template = await download('Download template')
  assert.equal(requests.length, 0)
  await p.locator('.bulk input').setInputFiles({
    name: 'bad.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Cost,Quantity\n1,3'),
  })
  await p.locator('.bulk [role=alert]').waitFor()
  assert.equal(requests.length, 0)
  const report = await download(() =>
    p
      .locator('.bulk input')
      .setInputFiles({ name: 'template.csv', mimeType: 'text/csv', buffer: template }),
  )
  assert.match(report.toString(), /10.90,99.10,66.10/)
  await left(2)
  await p.locator('.sellerSettings summary').click()
  await choose('Offsite Ads', '15%')
  assert.equal(await profit.innerText(), 'USD 49.60')
  await click('Add to worksheet')
  await p.locator('.targetPrice button').click()
  assert.ok(Number((await profit.innerText()).split(' ')[1]) >= 25)
  await click('Add to worksheet')
  assert.equal(await p.locator('.bulk tbody tr').count(), 2)
  await choose('Bank country', 'United Kingdom')
  await p.getByLabel('Listing fee per item').fill('0.16')
  await profit.filter({ hasText: 'GBP' }).waitFor()
  await click('Reset')
  const fill = (key, value) => p.getByLabel(key, { exact: true }).fill(String(value))
  const line = async (label, value) => {
    const entry = p
      .locator('.saleSummary .saleLine')
      .filter({ has: p.getByText(label, { exact: true }) })
    assert.equal(await entry.locator('span, b').last().innerText(), value, label)
  }
  for (const [country, currency] of [
    ['Australia', 'AUD'],
    ['New Zealand', 'NZD'],
    ['Canada', 'CAD'],
  ]) {
    await choose('Bank country', country)
    await fill('Listing fee per item', 0.25)
    const foreign = p.getByRole('checkbox', {
      name: country === 'Canada' ? /outside Canada and the US/ : /International order/,
    })
    assert.equal(await foreign.isChecked(), false)
    await line('Payment processing', currency + (country === 'New Zealand' ? ' 3.60' : ' 3.55'))
    await foreign.check()
    await line('Payment processing', currency + (country === 'New Zealand' ? ' 4.70' : ' 4.65'))
  }
  await line('Regulatory fee', 'CAD 0.55')
  await fill('Gift wrap per order', 10)
  await line('Regulatory fee', 'CAD 0.60')
  await line('Payment processing', 'CAD 5.05')
  await choose('Offsite Ads', '12%')
  await fill('Ad fee cap', 125)
  await fill('Item price', 2000)
  await line('Advertising', 'CAD 125.00')
  await choose('Bank country', 'United States')
  assert.equal(await p.getByLabel('Processing rate (%)').inputValue(), '3')
  await visit('ebay-fee-calculator')
  assert.equal(await profit.innerText(), 'USD 61.64')
  for (const field of ['Item cost', 'Shipping charged', 'Shipping cost']) {
    await p.getByLabel(field, { exact: true }).fill('0')
  }
  await p.getByLabel('Item price', { exact: true }).fill('1000')
  await choose('Listing category', 'Electronics')
  const hint = p.locator('.categoryHint')
  assert.equal(await hint.count(), 0)
  await p.getByLabel('Basic or higher eBay Store').check()
  assert.match(await hint.innerText(), /Tripods and supports.*Most categories/)
  assert.match(await hint.locator('a').getAttribute('href'), /store-selling-fees\?id=4809$/)
  assert.equal(await profit.innerText(), 'USD 906.10')
  for (const category of ['Tripods & supports', 'Most categories']) {
    await choose('Listing category', category)
    assert.equal(await hint.count(), 0)
    assert.equal(await profit.innerText(), 'USD 872.60')
    assert.equal(await p.locator('.saleSummary summary b').innerText(), 'USD -127.40')
  }
  await choose('Listing category', 'Heavy equipment')
  await line('Insertion fee', 'USD 20.00')
  await line('Total fees', 'USD -45.40')
  await p.getByLabel('Basic or higher eBay Store').uncheck()
  await line('Total fees', 'USD -50.40')
  await p.getByLabel('Basic or higher eBay Store').check()
  await choose('Listing category', 'Motors tires')
  await fill('Item price', 2000)
  await line('Final value fee', 'USD 118.50')
  await p.locator('.sellerSettings summary').click()
  await p.getByRole('checkbox', { name: /US seller/ }).check()
  await line('International fee', 'USD 33.00')
  await choose('Seller performance', 'Below Standard (4+ months) · 7%')
  await line('Performance fee', 'USD 140.00')
  await line('Total fees', 'USD -291.90')
  await p.locator('.bulk summary').click()
  const batch = await download(() =>
    p.locator('.bulk input').setInputFiles({
      name: 'tires.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'SKU,Price,Cost,Quantity,Shipping,Postage,Extra\nT1,2000,0,1,0,0,0\nT2,1000,0,2,0,0,0',
      ),
    }),
  )
  const [header, first, second] = batch.toString().trim().split(/\r?\n/)
  assert.match(header, /International fee,Performance fee,Total fees/)
  assert.match(first, /33.00,140.00,291.90,1708.10,1708.10/)
  assert.match(second, /33.00,140.00,363.40,1636.60,1636.60/)
  await left(1)
  await fill('Shipping charged', 10)
  await fill('Shipping subject to final value fees', 0)
  await line('Final value fee', 'USD 118.50')
  await line('Revenue', 'USD 2,010.00')
  await click('Reset')
  await choose('Listing category', 'Books and movies')
  assert.equal(await profit.innerText(), 'USD 59.77')
  await fill('Item price', 9.26)
  await fill('Item cost', 0)
  await fill('Shipping charged', 0)
  await fill('Shipping cost', 0)
  await choose('Listing category', 'Most categories')
  await fill('Sales tax (%)', 8)
  await fill('Target', 7.6)
  await line('Order fee', 'USD 0.30')
  assert.equal(await profit.innerText(), 'USD 7.60')
  assert.match(await p.locator('.targetPrice button').innerText(), /USD 9.26/)
  await visit('sku-generator')
  await click(/Add attribute/)
  await p.getByLabel('Attribute 1').fill('Fabric')
  await p.getByLabel('Values', { exact: true }).fill('Wool,Silk')
  await p.locator('.sellerSettings summary').click()
  await choose('Variant characters', '2')
  await click('Generate SKUs')
  await click('Add and retain')
  await p.getByLabel('Product code', { exact: true }).fill('TOP')
  await click('Generate SKUs')
  await p.locator('.resultLock .btn').waitFor()
  assert.equal(await p.locator('.skuList tbody tr').count(), 0)
  const list = await download('Download list')
  assert.match(list.toString(), /TEE-NA-S-WO/)
  assert.doesNotMatch(list.toString(), /TOP-SA-L-SI/)
  await left(0)
  await visit('bulk-barcode-generator')
  await click('Try a sample')
  await choose('Paper', '5160 · 3 × 10')
  const png = unzipSync(await download('PNG ZIP'))
  assert.equal(Object.keys(png).length, 3)
  assert.equal(Object.values(png)[0][1], 80)
  await visit('ebay-fee-calculator')
  await p.getByLabel('Item price', { exact: true }).fill('88')
  await download('Download CSV')
  assert.deepEqual(requests, ['etsy', 'ebay', 'sku', 'sku'])
  await left(0)
  assert.equal(await p.getByLabel('Item price', { exact: true }).inputValue(), '88')
  console.log('PASS platform fees, target price, CSV, SKU list, PNG ZIP, shared quota and paywall')
  for (const slug of [
    'etsy-fee-calculator',
    'ebay-fee-calculator',
    'sku-generator',
    'face-redactor',
  ]) {
    await visit(slug)
    if (slug === 'face-redactor') {
      await click('Try a sample')
      await role('button', 'Find faces').waitFor()
    } else {
      await p.locator('.sellerSettings summary').click()
      if (slug === 'sku-generator') await click(/Add attribute/)
    }
    for (const width of [320, 390, 768, 1366]) {
      await p.setViewportSize({ width, height: 890 })
      await fit()
      if (process.env.YM_SHOTS && [390, 1366].includes(width))
        await p.screenshot({ path: process.env.YM_SHOTS + '/' + slug + width + '.png' })
    }
  }
  assert.deepEqual(errors, [])
  console.log('PASS responsive seller and face controls, no unexpected requests')
} finally {
  await browser.close()
}
