import { toolSlugs } from '../src/offers.ts'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const page = await browser.newPage()
page.setDefaultTimeout(6000)
const errors = [],
  sent = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 150))
})
let state = 'new'
await page.route('**/api/payments/*', (route) => {
  const req = route.request()
  assert.equal(req.url(), base + '/api/payments/day')
  const data = req.postDataJSON()
  assert.deepEqual(Object.keys(data), ['action'])
  sent.push(data.action)
  assert.ok(['start', 'status'].includes(data.action))
  return route.fulfill({
    json: {
      state: state === 'member' ? 'paid' : state,
      plan: state === 'member' ? 'month' : 'day',
      expires: Date.now() + 86400000,
      url:
        data.action === 'start' || state === 'pending'
          ? 'https://www.creem.io/test-checkout'
          : undefined,
      ...(data.action === 'start' ? { state: 'pending' } : {}),
    },
  })
})
await page.route('https://www.creem.io/**', (route) => route.fulfill({ body: 'Checkout stub' }))
const dialog = page.getByRole('dialog')
const tiers = page.locator('.tierLink')
const fit = async () =>
  assert.ok(
    await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('dialog')].every(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      ),
    ),
  )
const snap = async (name) => {
  if (process.env.YM_SHOTS)
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png' })
}
try {
  for (const lang of ['', '/zh', '/de', '/es', '/ja', '/fr']) {
    await page.setViewportSize({ width: lang ? 320 : 1360, height: lang ? 660 : 850 })
    await page.goto(base + lang + '/pricing', { waitUntil: 'networkidle' })
    await fit()
    await snap('tiers' + (lang.slice(1) || 'en'))
    const before = sent.length
    await tiers.nth(1).click()
    await dialog.waitFor()
    assert.equal(await dialog.locator('.batchChoices a').count(), Object.keys(toolSlugs).length)
    assert.equal(await dialog.locator('.batchChoices small').count(), 0)
    assert.equal(sent.length, before)
    await fit()
    if (!lang) await snap('single')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await tiers.nth(2).click()
    await dialog.locator('.btn:enabled').waitFor()
    assert.deepEqual(sent.slice(before), ['status'])
    assert.equal(await dialog.locator('li').count(), 0)
    assert.match(await dialog.locator('.btn').innerText(), /\$2\.99/)
    await fit()
    if (!lang || lang === '/de') await snap('day' + lang.slice(1))
    await dialog.locator('header button').click()
    await tiers.nth(1).click()
    await dialog.locator('.batchChoices a').first().click()
    await page.locator('.batchHint').waitFor()
    assert.equal(page.url(), base + lang + '/split-csv-by-column?plan=single')
    await fit()
  }
  assert.ok(sent.every((x) => x === 'status'))
  await page.goto(base + '/pricing#day-pass')
  await dialog.locator('.btn').click()
  await page.waitForURL('https://www.creem.io/test-checkout')
  assert.equal(sent.filter((x) => x === 'start').length, 1)
  for (state of ['member', 'paid', 'pending', 'paused']) {
    await page.goto(base + '/pricing#day-pass')
    if (state === 'member' || state === 'paid') {
      await dialog.locator('.passGranted').waitFor()
      assert.equal(await dialog.locator('.btn').count(), 0)
      assert.equal(await dialog.locator('.batchChoices a').count(), Object.keys(toolSlugs).length)
    } else if (state === 'pending') await dialog.getByText(/Resume checkout/).waitFor()
    else await dialog.getByText(/New payments are unavailable/).waitFor()
    await page.goto(base + '/pricing')
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS six locales, keyboard, mobile, single batch, day status, explicit checkout, Pro and pending states',
  )
} finally {
  await browser.close()
}
