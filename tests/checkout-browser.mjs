// Run against dist-test only. Playwright intercepts all payment requests before they leave the browser.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { write, utils } from '@e965/xlsx'
import { offers, price } from '../src/offers.ts'
const server = await preview({
  build: { outDir: 'dist-test' },
  preview: { host: '127.0.0.1', port: 4192, strictPort: true },
})
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 820 } })
  const errors = [],
    orders = new Map()
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(12000)
  let last,
    requests = 0
  await page.route('**/api/payments/*', async (route) => {
    const req = route.request(),
      data = req.postDataJSON()
    assert.deepEqual(Object.keys(data).sort(), ['batch', 'plan', 'tool'])
    assert.match(data.batch, /^[a-f0-9-]{36}$/)
    requests++
    last = data
    const key = data.plan === 'day' || orders.get('day') === 'paid' ? 'day' : data.tool + data.batch
    if (req.url().endsWith('/start')) orders.set(key, 'pending')
    await route.fulfill({
      json: {
        plan: key === 'day' ? 'day' : 'single',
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
  for (const [tool, spec] of Object.entries(offers)) {
    async function open(n) {
      await page.goto('http://127.0.0.1:4192/' + spec.slug)
      await page.locator('.sandboxNotice').waitFor()
      await upload(inputs[tool](n))
      if (tool === 'csv') await page.getByLabel('Split by column').selectOption('1')
    }
    const before = requests
    await open(spec.limit)
    if (tool === 'csv') await button('Prepare ZIP').waitFor()
    else await button(output[tool][0]).waitFor()
    assert.equal(requests, before)
    await open(spec.limit + 1)
    const pay = button('Test payment · ' + price(tool))
    await pay.waitFor()
    assert.equal(last.tool, tool)
    const original = last.batch
    for (const label of output[tool]) assert.equal(await button(label).count(), 0)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      tool + ' mobile overflow',
    )
    await pay.click()
    await page.getByText('Waiting for payment', { exact: true }).waitFor()
    const key = tool + original
    orders.set(key, 'paid')
    await button('Check again').click()
    for (const label of output[tool]) {
      const [download] = await Promise.all([page.waitForEvent('download'), button(label).click()])
      assert.equal(await download.failure(), null)
    }
    await open(spec.limit + 1)
    await button(output[tool][0]).waitFor()
    assert.equal(last.batch, original)
    if (tool === 'excel') {
      await page.getByLabel('Split by').selectOption('1')
      await pay.waitFor()
      assert.notEqual(last.batch, original)
      await page.getByLabel('Split by').selectOption('0')
      await button('Download ZIP').waitFor()
    }
    if (tool === 'bars') {
      await page.getByLabel('Paper').selectOption('Letter')
      await button('Download PDF').waitFor()
    }
    orders.set(key, 'revoked')
    await button(output[tool][0]).click()
    await page.getByText('Download access withdrawn', { exact: true }).waitFor()
    assert.equal(await button(output[tool][0]).count(), 0)
    console.log('PASS', tool, 'free limit, paywall, all formats, restore, revocation')
  }
  await page.goto('http://127.0.0.1:4192/' + offers.excel.slug)
  await upload(inputs.excel(8))
  await button('Test payment · $1.99').waitFor()
  const choosePass = page.getByRole('radio', { name: /24-hour pass/ })
  await choosePass.check()
  await button('Test payment · $3.99').click()
  await page.getByText('Waiting for payment', { exact: true }).waitFor()
  assert.equal(last.plan, 'day')
  orders.set('day', 'paid')
  await button('Check again').click()
  await page.getByText(/All tools unlocked in this browser until/).waitFor()
  await page.goto('http://127.0.0.1:4192/' + offers.bars.slug)
  await upload(inputs.bars(33))
  await button('Download PDF').waitFor()
  await page.getByText(/All tools unlocked in this browser until/).waitFor()
  assert.equal(await page.locator('.plans').count(), 0)
  orders.set('day', 'revoked')
  await button('Download PDF').click()
  await button('Test payment · $1.99').waitFor()
  assert.equal(await button('Download PDF').count(), 0)
  console.log('PASS day pass, cross-tool restore, expiration or refund blocks download')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
