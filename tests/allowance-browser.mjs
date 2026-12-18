import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { toolSlugs } from '../src/offers.ts'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base === 'https://yepmix.com'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
const context = await browser.newContext()
context.setDefaultTimeout(live ? 25000 : 9000)
const errors = []
const checks = []
const newPage = async () => {
  const tab = await context.newPage()
  tab.on('pageerror', (e) => errors.push(e.message))
  return tab
}
const p = await newPage()
await context.route('**/api/payments/*', (r) => {
  const req = r.request()
  if (!['access', 'status'].includes(req.url().split('/').pop())) {
    errors.push('Unexpected payment action')
    return r.abort()
  }
  const data = req.postDataJSON()
  assert.deepEqual(Object.keys(data).sort(), ['batch', 'plan', 'tool'])
  assert.match(data.batch, /^[a-f0-9-]{36}$/)
  checks.push(data)
  return r.continue()
})
const meter = (tab, left) =>
  tab
    .locator('.exportMeter strong')
    .filter({ hasText: left + ' / 3' })
    .waitFor()
const sku = async (tab, code) => {
  await tab.locator('.sku input').first().fill(code)
}
const button = (tab) => tab.locator('.skuList .btn')
const download = async (tab, btn = button(tab)) => {
  const [dl] = await Promise.all([tab.waitForEvent('download'), btn.click()])
  assert.equal(await dl.failure(), null)
}
try {
  for (const lang of ['', '/zh', '/ja', '/fr', '/de', '/es']) {
    await p.goto(base + (lang || '/'), { waitUntil: 'networkidle' })
    const modes = p.locator('.mode button')
    for (const index of [1, 0]) {
      await modes.nth(index).click()
      await p.locator('.mode button[aria-pressed="true"]').nth(0).waitFor()
      await p.waitForFunction(
        (i) => document.querySelectorAll('.mode button')[i].getAttribute('aria-pressed') === 'true',
        index,
      )
      const colors = await p
        .locator('[data-tool*="csv"] .toolIcon')
        .evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).color))
      assert.ok(colors.length >= 5)
      assert.deepEqual([...new Set(colors)], ['rgb(17, 146, 84)'])
    }
  }
  console.log('PASS all CSV icons green in grid and list in six languages')
  for (const slug of Object.values(toolSlugs)) {
    const response = await p.goto(base + '/' + slug)
    assert.equal(response.status(), 200)
    await meter(p, 3)
  }
  console.log('PASS ' + Object.keys(toolSlugs).length + ' tools show shared allowance')
  await p.goto(base + '/sku-generator')
  await meter(p, 3)
  await download(p)
  await meter(p, 3)
  assert.equal(checks.length, 0)
  await sku(p, 'ABC')
  await meter(p, 3)
  await button(p).click()
  await meter(p, 2)
  assert.equal(await p.locator('.skuList tbody tr').count(), 6)
  await download(p)
  await meter(p, 2)
  await download(p)
  await meter(p, 2)
  assert.equal(checks.length, 1)
  await sku(p, 'BCD')
  await button(p).click()
  await meter(p, 1)
  await download(p)
  await meter(p, 1)
  const q = await newPage()
  await q.goto(base + '/sku-generator')
  await meter(q, 1)
  await Promise.all([sku(p, 'THIRD'), sku(q, 'FOURTH')])
  const downloads = []
  for (const tab of [p, q]) tab.on('download', () => downloads.push(tab))
  await Promise.all([button(p).click(), button(q).click()])
  const loser = await Promise.race(
    [p, q].map(async (tab) => {
      await tab.locator('.resultLock .btn').waitFor()
      return tab
    }),
  )
  const winner = loser === p ? q : p
  await Promise.all([meter(p, 0), meter(q, 0)])
  assert.deepEqual(downloads, [])
  assert.equal(await loser.locator('.skuList tbody tr').count(), 0)
  assert.equal(await loser.locator('dialog[open]').count(), 0)
  await loser.locator('.resultLock .btn').click()
  const modal = loser.locator('dialog.exportPay')
  await modal.getByText('Pay $1.00', { exact: true }).waitFor()
  for (const price of ['$1.00', '$2.99', '$5.99'])
    assert.ok((await modal.innerText()).includes(price))
  await loser.setViewportSize({ width: 320, height: 640 })
  assert.ok(await modal.evaluate((m) => m.scrollWidth <= m.clientWidth + 1))
  await modal.getByText('Back to preview').click()
  assert.ok(['THIRD', 'FOURTH'].includes(await loser.locator('.sku input').first().inputValue()))
  await download(winner)
  await loser.getByText('Reset example').click()
  await download(loser)
  await meter(loser, 0)
  await loser.goto(base + '/margin-calculator')
  await meter(loser, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS concurrent last batch, repeats, sample, cross-tool balance, pricing and preview retention, no checkout',
  )
} finally {
  await browser.close()
}
