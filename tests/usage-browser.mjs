// Serve the built assets with Playwright routing. No network or real checkout.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import worker from '../payments/worker.ts'
import { toolSlugs } from '../src/offers.ts'
const origin = 'https://yepmix.com'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const points = [],
  errors = [],
  reports = []
const env = { CREEM_MODE: 'prod', USAGE: { writeDataPoint: (p) => points.push(p.blobs) } }
let offline = false
async function tab(signal) {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } })
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => errors.push(e.message))
  if (signal)
    await page.addInitScript(
      (s) => Object.defineProperty(navigator, s, { value: s === 'doNotTrack' ? '1' : true }),
      signal,
    )
  await page.context().addCookies([{ name: 'checkout', value: 'secret', url: origin }])
  await page.context().route('**/*', async (route) => {
    const r = route.request(),
      url = new URL(r.url()),
      path = url.pathname
    if (url.origin !== origin) {
      errors.push('external host')
      return route.abort()
    }
    if (path === '/api/usage') {
      const h = await r.allHeaders(),
        body = r.postData()
      if (
        h.cookie ||
        h.referer ||
        h.authorization ||
        body.includes('secret') ||
        url.search ||
        !body
      )
        errors.push('private data')
      reports.push(r.postDataJSON())
      if (offline) return route.abort()
      const response = await worker.fetch(
        new Request(r.url(), { method: r.method(), headers: h, body }),
        env,
      )
      if (response.status !== 204)
        errors.push([response.status, h.origin, h['content-length'], body])
      return route.fulfill({ status: response.status })
    }
    if (path.startsWith('/api/payments/')) {
      const data = r.postDataJSON()
      return route.fulfill({
        json: { state: path.endsWith('/start') ? 'pending' : 'new', plan: data.plan || 'single' },
      })
    }
    const f =
      'dist' + (path === '/' ? '/index.html' : path.startsWith('/assets/') ? path : path + '.html')
    if (!existsSync(f)) return route.fulfill({ status: 404 })
    return route.fulfill({ path: f })
  })
  return page
}
async function go(p, path) {
  await p.goto(origin + path + '?secret=' + Math.random() + '#secret')
  await p.locator('#root[data-ready]').waitFor()
}
const flush = async (p) => {
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await p.waitForTimeout(120)
}
const events = () => points.splice(0).map((v) => v[0])
const file = (key, price = '25') => ({
  name: 'secret.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(
    'Order,Channel,Sales,Refunds,Product cost,Shipping cost,Fees\nsecret' +
      key +
      ',Store,' +
      price +
      ',0,3,2,1',
  ),
})
async function run(p, ...args) {
  await go(p, '/order-profit-report')
  await p.locator('input[type=file]').setInputFiles(file(...args))
  await p.locator('.reports fieldset .btn').click()
}
try {
  const p = await tab()
  await go(p, '/zh')
  await p.locator('input[type=search],.search input').first().fill('secret')
  assert.equal(reports.length, 0)
  await flush(p)
  assert.deepEqual(errors, [])
  assert.deepEqual(events(), ['view', 'search'])
  assert.deepEqual(reports[0].slice(0, 3), ['home', 'zh', 'small'])
  await go(p, '/margin-calculator')
  const field = p.locator('.calc .inputs input[inputmode=decimal]').first()
  await field.focus()
  await field.blur()
  await flush(p)
  assert.deepEqual(events(), ['view'])
  await field.fill('18')
  await field.blur()
  await flush(p)
  assert.deepEqual(events(), ['tool_start', 'calculation'])
  await run(p, 0, 'secret')
  await p.locator('.redError').waitFor()
  await flush(p)
  assert.deepEqual(events(), ['view', 'tool_start', 'process_error'])
  for (const i of [1, 2, 3]) {
    await run(p, i)
    await p.locator('.reportTabs').waitFor()
    if (i === 1)
      await Promise.all([p.waitForEvent('download'), p.locator('.reportAnchor .btn').click()])
    await flush(p)
    assert.deepEqual(events(), [
      'view',
      'tool_start',
      'result_ready',
      'free_unlock',
      ...(i === 1 ? ['download'] : []),
    ])
  }
  await run(p, 4)
  await p.locator('.resultLock .btn').click()
  await p.getByRole('button', { name: 'Pay $1.00', exact: true }).click()
  await p.getByText('Waiting for payment', { exact: true }).waitFor()
  await flush(p)
  assert.deepEqual(events(), [
    'view',
    'tool_start',
    'result_ready',
    'paywall',
    'unlock_click',
    'checkout',
  ])
  assert.equal(reports.at(-1)[3].at(-1)[1], 'single')
  await p.getByRole('button', { name: 'Back to preview' }).click()
  offline = true
  await run(p, 1)
  await p.locator('.reportTabs').waitFor()
  await flush(p)
  await Promise.all([p.waitForEvent('download'), p.locator('.reportAnchor .btn').click()])
  await flush(p)
  offline = false
  assert.deepEqual(errors, [])
  console.log(
    'PASS batched, cookie-free and referrer-free funnel, errors, simulated checkout and offline analytics',
  )
  const before = reports.length
  for (const lang of ['', '/zh', '/de', '/fr', '/ja', '/es']) {
    await go(p, lang + '/privacy')
    const input = p.locator('.usagePreference input')
    await input.uncheck()
    assert.equal(await input.isChecked(), false)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.match(await p.locator('main').innerText(), /Cloudflare Workers Analytics Engine/)
    await flush(p)
  }
  await go(p, '/pricing')
  await flush(p)
  for (const signal of ['globalPrivacyControl', 'doNotTrack']) {
    const other = await tab(signal)
    await go(other, '/privacy')
    await flush(other)
    assert.ok(await other.locator('.usagePreference input').isDisabled())
    await other.close()
  }
  assert.equal(reports.length, before)
  assert.deepEqual(errors, [])
  console.log(
    'PASS six localized privacy pages, opt-out, DNT, GPC and no queued events after disabling',
  )
  if (process.argv.includes('--all')) {
    const all = await tab()
    for (const slug of Object.values(toolSlugs)) {
      await go(all, '/' + slug)
      await flush(all)
      assert.deepEqual(points.splice(0), [['view', slug, 'en', 'small', '']], slug)
    }
    assert.deepEqual(errors, [])
    console.log('PASS all 100 tool page views including lazy workspaces')
  }
} finally {
  await browser.close()
}
