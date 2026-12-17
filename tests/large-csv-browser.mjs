// Generated fixtures only. Never create orders or contact a payment provider.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = [],
  requests = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(60000)
let granted
await page.route('**/*', (route) => {
  const req = route.request()
  if (req.method() === 'GET') return route.continue()
  if (![base + '/api/payments/access', base + '/api/payments/status'].includes(req.url())) {
    errors.push('Unexpected upload or order')
    return route.abort()
  }
  const data = req.postDataJSON()
  requests.push(data)
  return route.fulfill({
    json: {
      state: data.batch === granted ? 'paid' : 'new',
      plan: 'single',
      expires: Date.now() + 86400000,
    },
  })
})
const button = (name) => page.getByRole('button', { name, exact: true })
const field = (name) => page.getByLabel(name, { exact: true })
const scope = page.locator('.largeCSV')
const prepare = () => button('Prepare ZIP').click()
const file = async (text, name = 'my-private-source.csv') =>
  scope
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) })
async function open(lang = '') {
  await page.goto(base + lang + '/split-csv-by-column')
  await page.locator('.fileModes button').nth(2).click()
  await scope.waitFor()
}
async function select(label, option) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}
async function download(locator) {
  const [d] = await Promise.all([page.waitForEvent('download'), locator.click()])
  assert.equal(await d.failure(), null)
  return unzipSync(new Uint8Array(await readFile(await d.path())))
}
async function fit() {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
}
async function snap(name) {
  if (process.env.YM_SHOTS)
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}
try {
  await open()
  await file('h,v\n1,"broken')
  await prepare()
  await scope.getByRole('alert').waitFor()
  assert.match(await scope.getByRole('alert').innerText(), /quotation/)
  await button('Start over').click()
  await file('A\tB\n01\t=42\n02\tc\n03\td\n', 'data.tsv')
  await select('Split method', 'Split by column')
  await select('Column', '2 · B')
  await prepare()
  await scope.locator('.warning').waitFor()
  assert.ok(await button('Download ZIP').isDisabled())
  await scope.getByRole('checkbox').check()
  const parts = await download(button('Download ZIP'))
  assert.equal(Object.keys(parts).length, 3)
  assert.equal(strFromU8(parts['001-_42.csv']), 'A\tB\n01\t=42\n')
  assert.equal(strFromU8(parts['003-d.csv']), 'A\tB\n03\td\n')
  await field('Header rows').fill('0')
  await field('Column number').fill('1')
  assert.equal(await button('Download ZIP').count(), 0)
  await select('Split method', 'File count')
  await prepare()
  await scope.locator('.stFiles').waitFor()
  assert.equal(await scope.locator('.stFiles div').count(), 2)
  assert.equal(requests.length, 1)
  await scope.getByRole('checkbox').check()
  await download(button('Download ZIP'))
  await field('File count').fill('3')
  await prepare()
  await scope.getByRole('checkbox').check()
  await download(button('Download ZIP'))
  await page.locator('.exportMeter strong').filter({ hasText: '0 / 3' }).waitFor()
  assert.equal(requests.length, 3)
  requests.length = 0
  console.log(
    'PASS invalid quotes, reset, TSV header picker, formula guard, three free batches, no headers and count',
  )
  const data =
    'ID,Name\n' +
    Array.from({ length: 25000 }, (_, i) => i + 1 + ',private' + (i + 1) + '\n').join('')
  async function high() {
    await open()
    await file(data)
    await select('Split method', 'Split by column')
    await select('Column', '2 · Name')
    await prepare()
    await scope.locator('.stFiles').waitFor()
  }
  await high()
  assert.match(await scope.locator('.stFiles strong').innerText(), /25,000/)
  assert.equal(await scope.locator('.stFiles div').count(), 25)
  await button('Next page').click()
  assert.match(await scope.locator('.stFiles div').first().innerText(), /00026-private26\.csv/)
  await button('Previous page').click()
  const search = page.getByRole('searchbox', { name: 'Search groups' })
  await search.fill('no-matches')
  assert.match(await scope.locator('.stFiles').innerText(), /No matching groups/)
  await search.fill('PRIVATE25000')
  assert.equal(await scope.locator('.stFiles div').count(), 1)
  await button('Download ZIP').click()
  await button('Pay $1.00').waitFor()
  await snap('large-25000')
  assert.equal(await scope.locator('[download]').count(), 0)
  assert.equal(requests.length, 2)
  granted = requests[0].batch
  await high()
  const result = await download(button('Download ZIP'))
  assert.equal(Object.keys(result).length, 25000)
  for (let i = 1; i <= 25000; i++) {
    const key = String(i).padStart(5, '0') + '-private' + i + '.csv'
    assert.equal(strFromU8(result[key]), 'ID,Name\n' + i + ',private' + i + '\n')
  }
  assert.deepEqual(
    requests.map((r) => r.batch),
    [granted, granted, granted],
  )
  await select('Split method', 'File count')
  await field('File count').fill('4')
  await prepare()
  await button('Download ZIP').click()
  await button('Pay $1.00').waitFor()
  assert.notEqual(requests.at(-1).batch, granted)
  for (const body of requests) {
    assert.deepEqual(Object.keys(body).sort(), ['batch', 'plan', 'tool'])
    assert.match(body.batch, /^[0-9a-f-]{36}$/)
    assert.equal(body.tool, 'csv')
    assert.equal(body.plan, 'single')
  }
  console.log(
    'PASS all 25,000 entries, paging, search, private batch ID, simulated entitlement, changed settings',
  )
  await open()
  await file('A,B\n' + '1,aaaaaaaaaaaaaaaaaaaaa\n'.repeat(500000))
  await prepare()
  await button('Cancel').click()
  assert.equal(await scope.locator('progress').count(), 0)
  assert.ok(await button('Prepare ZIP').isEnabled())
  const before = requests.length
  await page.setViewportSize({ width: 320, height: 680 })
  for (const lang of ['', '/de', '/fr', '/es', '/ja']) {
    await open(lang)
    await fit()
    await file('a,b\n1,x\n2,y\n3,z', '長いファイル名'.repeat(8) + '.csv')
    await scope.locator('fieldset button.btn').click()
    await scope.locator('.stBox > .stRow > button.btn').waitFor()
    await fit()
    if (lang === '/de') await snap('large-mobile')
  }
  assert.equal(requests.length, before)
  assert.deepEqual(errors, [])
  console.log('PASS cancellation, five locales at 320px, no uploads')
} catch (e) {
  console.error(errors, (await scope.allInnerTexts()).join('').slice(-900))
  throw e
} finally {
  await browser.close()
}
