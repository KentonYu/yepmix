// Run against a local production build only. No checkout, uploads or real payments.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { read, utils } from '@e965/xlsx'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname))
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const p = await browser.newPage({ viewport: { width: 360, height: 800 } })
p.setDefaultTimeout(15000)
const errors = [],
  calls = []
let paid, pending
p.on('pageerror', (e) => errors.push(e.message))
await p.route('**/api/payments/*', (r) => {
  const body = r.request().postDataJSON()
  if (
    !/\/(access|status)$/.test(r.request().url()) ||
    Object.keys(body).sort().join() !== 'batch,plan,tool'
  )
    errors.push('unexpected payment request')
  calls.push(body.batch)
  return r.fulfill({
    json:
      body.batch === paid
        ? { plan: 'single', state: 'paid', expires: Date.now() + 86400000 }
        : {
            plan: 'single',
            state:
              body.batch === pending && r.request().url().endsWith('/status') ? 'pending' : 'new',
          },
  })
})
const head = 'Order,Channel,Sales,Refunds,Product cost,Shipping cost,Fees'
const source = (prefix, n = 6) =>
  [head, ...Array.from({ length: n }, (_, i) => prefix + i + ',Store,103.00,3,10,20,5')].join('\n')
const file = (text) => ({ name: 'orders.csv', mimeType: 'text/csv', buffer: Buffer.from(text) })
async function go(tab, lang = '') {
  await tab.goto(base + lang + '/order-profit-report')
  await tab.locator('#root[data-ready]').waitFor()
}
async function run(tab, text) {
  await tab.locator('input[type=file]').setInputFiles(file(text))
  await tab.locator('.reports fieldset .btn').click()
}
const meter = (tab, n) =>
  tab
    .locator('.exportMeter strong')
    .filter({ hasText: n + ' / 3' })
    .waitFor()
const open = (tab) => tab.locator('.reportTabs button').first().waitFor()
async function exportBook(tab) {
  const [dl] = await Promise.all([
    tab.waitForEvent('download'),
    tab.locator('.reportAnchor .btn').click(),
  ])
  return readFile(await dl.path())
}
try {
  await go(p)
  await run(p, source('X', 1).replace(',103.00,', ',oops,'))
  await p.locator('.redError').waitFor()
  await meter(p, 3)
  assert.equal(calls.length, 0)
  let bytes
  for (const [i, prefix] of ['A', 'B', 'C'].entries()) {
    await go(p)
    await run(p, source(prefix))
    await open(p)
    await meter(p, 2 - i)
    if (!i) bytes = await exportBook(p)
  }
  assert.equal(new Set(calls).size, 3)
  for (const lang of ['', '/zh', '/de', '/fr', '/ja', '/es']) {
    await go(p, lang)
    await run(p, source('X'))
    await p.locator('.resultLock .btn').waitFor()
    assert.equal(await p.locator('.resultLock tbody tr').count(), 3)
    assert.equal(
      await p.locator('.reportTabs,.reportBar input,.reportAnchor [download],dialog[open]').count(),
      0,
    )
    assert.doesNotMatch(await p.locator('.reportAnchor').innerText(), /X3|X4|X5/)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.ok(
      await p.locator('.resultLock .btn').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    )
    if (lang === '/zh' && process.env.SCREEN_DIR)
      await p
        .locator('.resultLock')
        .screenshot({ path: process.env.SCREEN_DIR + '/locked-result.png' })
  }
  assert.equal(new Set(calls.slice(3)).size, 1)
  await go(p)
  await run(p, source('D', 1))
  await p.locator('.resultLock').waitFor()
  assert.equal(await p.locator('.reportAnchor td').count(), 0)
  const current = calls.at(-1)
  pending = current
  await p.locator('.resultLock .btn').click()
  await p.getByText('Waiting for payment', { exact: true }).waitFor()
  assert.equal(calls.at(-1), current)
  paid = current
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
  await open(p)
  assert.equal(await p.locator('dialog[open],.resultLock').count(), 0)
  const book = read(await exportBook(p))
  assert.equal(utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1 })[1][0], 'D0')
  await meter(p, 0)
  await go(p, '/zh')
  await run(p, source('A'))
  await open(p)
  await meter(p, 0)
  await go(p)
  await p.locator('.drop .link').click()
  await p.locator('.reports fieldset .btn').click()
  await open(p)
  await meter(p, 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS invalid, automatic 3 credits, all locales partial, small report, entitlement, repeat, samples',
  )
  // Recreate a pre-upgrade visitor whose single purchase was keyed by the exported workbook.
  const old = await browser.newPage()
  await go(old)
  await meter(old, 3)
  const prior = await old.evaluate(
    async ({ bytes }) => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open('yepmix-split', 1)
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
      const salt = crypto.randomUUID(),
        id = crypto.randomUUID()
      const header = JSON.stringify([salt, 'orderprofit-v1', '', 0])
      const data = await new Blob([header, new Uint8Array(bytes)]).arrayBuffer()
      const hash = await crypto.subtle.digest('SHA-256', data)
      const key = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
      await new Promise((resolve, reject) => {
        const tx = db.transaction('batches', 'readwrite')
        const s = tx.objectStore('batches')
        s.put(salt, 'salt')
        s.put({ id, until: Date.now() + 3600000 }, key)
        tx.oncomplete = resolve
        tx.onabort = reject
      })
      db.close()
      return id
    },
    { bytes: [...bytes] },
  )
  const ids = []
  await old.route('**/api/payments/access', (r) => {
    ids.push(r.request().postDataJSON().batch)
    return r.fulfill({ json: { state: 'paid', plan: 'single', expires: Date.now() + 3600000 } })
  })
  await run(old, source('A'))
  await open(old)
  await exportBook(old)
  assert.deepEqual(ids, [prior, prior])
  await meter(old, 3)
  console.log('PASS pre-upgrade single receipt retained for report view and download')
} finally {
  await browser.close()
}
