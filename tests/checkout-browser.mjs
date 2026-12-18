// Run against dist-test and dist. Playwright intercepts all payment requests before they leave the browser.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { write, utils } from '@e965/xlsx'
import { offers } from '../src/offers.ts'
const live = process.argv.includes('--prod')
const single = live ? 'Pay $1.00' : 'Test payment · $1.99'
const day = live ? 'Pay $2.99' : 'Test payment · $3.99'
const month = live ? 'Subscribe · $5.99/month' : 'Test subscription · $6.99/month'
const server = await preview({
  build: { outDir: live ? 'dist' : 'dist-test' },
  preview: { host: '127.0.0.1', port: 4192, strictPort: true },
})
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 820 } })
  const errors = [],
    orders = new Map()
  page.on('pageerror', (e) => errors.push(e.message))
  async function choose(label, option) {
    await page.getByRole('combobox', { name: label, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  page.setDefaultTimeout(12000)
  let last,
    requests = 0
  await page.route('**/api/payments/*', async (route) => {
    const req = route.request(),
      data = req.postDataJSON()
    if (req.url().endsWith('/pro')) {
      if (data.action === 'logout') orders.delete('month')
      if (data.action === 'restore') {
        assert.equal(data.email, 'test@example.com')
        assert.equal(data.license, 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY')
        orders.set('month', 'paid')
      }
      return route.fulfill({
        json: orders.has('month')
          ? {
              plan: 'month',
              state: 'paid',
              renewal: 'scheduled_cancel',
              expires: Date.now() + 86400000,
            }
          : { state: 'new' },
      })
    }
    assert.deepEqual(Object.keys(data).sort(), ['batch', 'plan', 'tool'])
    assert.match(data.batch, /^[a-f0-9-]{36}$/)
    requests++
    last = data
    const key =
      data.plan === 'month' || orders.get('month') === 'paid'
        ? 'month'
        : data.plan === 'day' || orders.get('day') === 'paid'
          ? 'day'
          : data.tool + data.batch
    if (req.url().endsWith('/start')) orders.set(key, 'pending')
    await route.fulfill({
      json: {
        renewal: key === 'month' && orders.get(key) === 'paid' ? 'active' : undefined,
        plan: key === 'month' ? 'month' : key === 'day' ? 'day' : 'single',
        state: orders.get(key) || 'new',
        expires: Date.now() + 86400000,
      },
    })
  })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const file = (name, b) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(b) })
  function upload(f) {
    return page.locator('input[type=file]').setInputFiles(f)
  }
  function rows(n) {
    return [['ID', 'Group'], ...Array.from({ length: n }, (_, i) => [String(i + 1), 'A' + i])]
  }
  const inputs = {
    csv: (n) =>
      file(
        'test.csv',
        rows(n)
          .map((r) => r.join(','))
          .join('\n'),
      ),
    excel: (n) => {
      const wb = utils.book_new()
      utils.book_append_sheet(wb, utils.aoa_to_sheet(rows(n)), 'Input')
      return file('test.xlsx', write(wb, { type: 'buffer', bookType: 'xlsx' }))
    },
    lookup: (n) => [inputs.csv(n), file('second.csv', 'ID,Stock\n1,42\n2,8')],
    bars: (n) =>
      file(
        'test.csv',
        rows(n)
          .map((r) => r.join(','))
          .join('\n'),
      ),
  }
  const output = {
    excel: ['Download ZIP', 'One workbook'],
    lookup: ['Download CSV', 'Download Excel', 'Download CSV · unmatched'],
    bars: ['Download PDF', 'SVG ZIP'],
    csv: ['Download ZIP'],
  }
  const take = async (label) => {
    const [download] = await Promise.all([page.waitForEvent('download'), button(label).click()])
    assert.equal(await download.failure(), null)
  }
  if (live) {
    await page.goto('http://127.0.0.1:4192/sku-generator')
    orders.set('day', 'paid')
    await page.locator('.sku input').first().fill('PAID')
    await button('Generate SKUs').click()
    await take('Download CSV')
    orders.delete('day')
    await page.goto('http://127.0.0.1:4192/' + offers.excel.slug)
    await page.route('**/api/payments/access', (r) => r.fulfill({ status: 503 }), { times: 1 })
    await upload(inputs.excel(5))
    await page.getByText('Could not check access').waitFor()
    await page.locator('.exportMeter strong').filter({ hasText: '3 / 3' }).waitFor()
    await button('Check again').click()
    await take('Download ZIP')
    const afterZip = requests
    await take('One workbook')
    assert.equal(requests, afterZip)
    await page.locator('.exportMeter strong').filter({ hasText: '2 / 3' }).waitFor()
    await page.goto('http://127.0.0.1:4192/sku-generator')
    for (const code of ['TRIAL2', 'TRIAL3']) {
      await page.locator('.sku input').first().fill(code)
      await button('Generate SKUs').click()
      await take('Download CSV')
    }
    await page.locator('.exportMeter strong').filter({ hasText: '0 / 3' }).waitFor()
  }
  for (const [tool, spec] of Object.entries(offers)) {
    async function open(n) {
      await page.goto('http://127.0.0.1:4192/' + spec.slug)
      if (!live) await page.locator('.sandboxNotice').waitFor()
      else assert.equal(await page.locator('.sandboxNotice').count(), 0)
      await upload(inputs[tool](n))
      if (tool === 'csv') await choose('Split by column', 'Group')
    }
    const before = requests
    await open(spec.limit)
    if (tool === 'csv') await button('Prepare ZIP').waitFor()
    else if (live) await page.locator('.resultLock .btn').waitFor()
    else await button(output[tool][0]).waitFor()
    assert.equal(requests, before + (live && tool !== 'csv' ? 1 : 0))
    await open(spec.limit + 1)
    if (live) {
      if (tool === 'csv') await button('Prepare ZIP').click()
      await page.locator('.resultLock .btn').click()
    }
    const pay = button(single)
    await pay.waitFor()
    assert.equal(last.tool, tool)
    const original = last.batch
    if (!live) for (const label of output[tool]) assert.equal(await button(label).count(), 0)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      tool + ' mobile overflow',
    )
    await pay.click()
    await page.getByText('Waiting for payment', { exact: true }).waitFor()
    const key = tool + original
    orders.set(key, 'paid')
    await button('Check again').click()
    if (live) await page.locator('dialog.exportPay').waitFor({ state: 'hidden' })
    for (const label of output[tool]) {
      await take(label)
    }
    await open(spec.limit + 1)
    if (live) {
      if (tool === 'csv') await button('Prepare ZIP').click()
      await take(output[tool][0])
    } else await button(output[tool][0]).waitFor()
    assert.equal(last.batch, original)
    if (tool === 'excel') {
      await choose('Split by', 'Group')
      if (live) {
        await take('Download ZIP')
        assert.equal(last.batch, original)
      } else {
        await pay.waitFor()
        assert.notEqual(last.batch, original)
      }
      await choose('Split by', 'ID')
      await button('Download ZIP').waitFor()
    }
    if (tool === 'bars') {
      await choose('Paper', 'US Letter')
      await button('Download PDF').waitFor()
    }
    orders.set(key, 'revoked')
    await button(live && tool === 'csv' ? 'Try download again' : output[tool][0]).click()
    await page
      .getByText('Access withdrawn', { exact: true })
      .waitFor()
    if (!live) assert.equal(await button(output[tool][0]).count(), 0)
    console.log('PASS', tool, 'free limit, paywall, all formats, restore, revocation')
  }
  await page.goto('http://127.0.0.1:4192/' + offers.excel.slug)
  await upload(inputs.excel(8))
  if (live) await page.locator('.resultLock .btn').click()
  await button(single).waitFor()
  const choosePass = page.getByRole('radio', { name: /24-hour pass/ })
  await choosePass.check()
  await button(day).click()
  await page.getByText('Waiting for payment', { exact: true }).waitFor()
  assert.equal(last.plan, 'day')
  orders.set('day', 'paid')
  await button('Check again').click()
  if (live) await button('Download ZIP').waitFor()
  else await page.getByText(/All tools unlocked in this browser until/).waitFor()
  await page.goto('http://127.0.0.1:4192/' + offers.bars.slug)
  await upload(inputs.bars(33))
  if (live) await take('Download PDF')
  else {
    await button('Download PDF').waitFor()
    await page.getByText(/All tools unlocked in this browser until/).waitFor()
  }
  assert.equal(await page.locator('.plans').count(), 0)
  orders.set('day', 'revoked')
  await button('Download PDF').click()
  await button(single).waitFor()
  if (!live) assert.equal(await button('Download PDF').count(), 0)
  console.log('PASS day pass, cross-tool restore, expiration or refund blocks download')
  await page.getByRole('radio', { name: /Pro/ }).check()
  await page.getByText(/Renews monthly until canceled/).waitFor()
  await button(month).click()
  await page.getByText('Waiting for payment', { exact: true }).waitFor()
  assert.equal(last.plan, 'month')
  orders.set('month', 'paid')
  await button('Check again').click()
  await page.getByText(/Pro · Paid through/).waitFor()
  await button(live ? 'Download' : 'Download PDF').waitFor()
  await button('Sign out on this device').click()
  await button(month).waitFor()
  await page.goto('http://127.0.0.1:4192/help#pro')
  await button(live ? 'Subscribe' : 'Test subscription').waitFor()
  await page.locator('#pro summary').click()
  await page.getByLabel('Purchase email').fill('test@example.com')
  await page.getByLabel('License key').fill('ABCDE-FGHIJ-KLMNO-PQRST-UVWXY')
  await button('Restore Pro').click()
  await page.getByText(/Pro · Ends on/).waitFor()
  assert.match(
    await page.locator('.proLinks a').getAttribute('href'),
    /^https:\/\/creem.io\/portal\/login$/,
  )
  await page.goto('http://127.0.0.1:4192/' + offers.excel.slug)
  await upload(inputs.excel(11))
  if (live) await take('Download ZIP')
  else await button('Download ZIP').waitFor()
  for (const lang of ['', 'zh/', 'ja/', 'de/', 'es/', 'fr/']) {
    await page.goto('http://127.0.0.1:4192/' + lang + 'help#pro')
    await page.locator('#pro .proLinks button.link').waitFor()
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      lang + ' mobile overflow',
    )
  }
  console.log(
    'PASS Pro pricing, renewal disclosure, sign-out, recovery, cancellation, all six locales',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
