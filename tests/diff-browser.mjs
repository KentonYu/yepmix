import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const page = await browser.newPage({ viewport: { width: 1250, height: 850 } })
page.setDefaultTimeout(14000)
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/*', (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (request.method() === 'GET' && url.origin === new URL(base).origin) return route.continue()
  errors.push('Unexpected ' + route.request().method())
  return route.abort()
})
const scope = page.locator('.studio')
let labels = {}
const tr = (k) => labels[k] ?? k
const btn = (k) => scope.getByRole('button', { name: tr(k), exact: true })
async function idle() {
  await scope.locator('fieldset:not([disabled])').waitFor()
  assert.deepEqual(await scope.locator('[role=alert]').allInnerTexts(), [])
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
}
async function click(label) {
  await btn(label).click()
  await idle()
}
async function select(label, value) {
  await scope.getByRole('combobox', { name: tr(label), exact: true }).click()
  await page.getByRole('option', { name: tr(value), exact: true }).click()
  await idle()
}
async function open(lang = 'en', source = fixture) {
  labels =
    lang === 'en'
      ? {}
      : JSON.parse(
          await readFile(new URL('../src/locales/' + lang + '.json', import.meta.url), 'utf8'),
        ).messages
  await page.goto(base + (lang === 'en' ? '' : '/' + lang) + '/csv-diff', {
    waitUntil: 'networkidle',
  })
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    btn('Choose files').click(),
  ])
  await chooser.setFiles(
    source.map(([name, text]) => ({
      name,
      mimeType: name.endsWith('.xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv',
      buffer: Buffer.from(text),
    })),
  )
  await btn('Compare').waitFor()
  await idle()
}
const fixture = [
  ['before.csv', 'Order,SKU,Price,Note\n100,01,12,null\n100,02,20,x\n200,03,0,old'],
  ['after.csv', 'Order,sku,Cost,Note,Extra\n100,02,22,x,b\n100,01,12,N/A,c\n300,03,1,new,d'],
]
async function file() {
  const [d] = await Promise.all([page.waitForEvent('download'), click('Download')])
  return (await readFile(await d.path(), 'utf8')).replace(/^\uFEFF/, '')
}
const report = async (delimiter = ',') => Papa.parse(await file(), { delimiter, header: true }).data
const toggle = (k) => scope.getByRole('checkbox', { name: tr(k), exact: true }).click()
async function shot(name) {
  if (process.env.YM_SHOTS)
    await scope.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png' })
}
async function setup() {
  await select(tr('Updated') + ' · Price', 'Cost')
  await toggle('Order')
  await toggle('Treat blanks, null and N/A as equal')
}
try {
  await page
    .context()
    .grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin })
  await open()
  await select('Updated · Price', 'Cost')
  await toggle('Order')
  await toggle('SKU')
  await btn('Compare').click()
  assert.match(await scope.getByRole('alert').innerText(), /Record 2.*Original has duplicate keys/)
  await toggle('SKU')
  await toggle('Treat blanks, null and N/A as equal')
  await shot('diff-settings')
  await click('Compare')
  const panel = scope.locator('.stDiffReview')
  await panel.waitFor()
  assert.equal(await panel.locator('article').count(), 3)
  await shot('diff-result')
  assert.deepEqual(
    (await report()).map((r) => r.Status),
    ['Changed', 'Removed', 'Added'],
  )
  await click('Changed 1')
  await select('Report', 'Side by side')
  await select('Output delimiter', ';')
  const [row] = await report(';')
  assert.deepEqual(
    [row['Original · Price'], row['Updated · Cost'], row['Updated · Extra']],
    ['20', '22', 'b'],
  )
  assert.deepEqual([row['Original row'], row['Updated row']], ['2', '1'])
  await click('Copy CSV')
  await panel.getByText('Copied', { exact: true }).waitFor()
  assert.equal(
    (await page.evaluate(() => navigator.clipboard.readText())).replaceAll('\r', ''),
    (await file()).replaceAll('\r', ''),
  )
  await click('Edit report')
  await scope.locator('.stExport').waitFor()
  assert.equal((await report())[0]['Updated · Cost'], '22')
  await click('Import settings')
  await select('Rows to include', 'Left join')
  await click('Compare')
  assert.equal((await report(';')).length, 2)
  await click('Edit comparison')
  await select('Rows to include', 'Inner join')
  await click('Compare')
  assert.equal((await report(';')).length, 1)
  await click('All rows 2')
  assert.equal((await report(';')).length, 2)
  console.log(
    'PASS composite keys, renamed fields, duplicate error, edited report, joins and clipboard',
  )
  await open('en', [
    ['a.csv', 'ID,X\n' + Array.from({ length: 24 }, (_, i) => i + ',old').join('\n')],
    ['b.csv', 'ID,X\n12,new'],
  ])
  await click('Compare')
  await click('Next page')
  assert.equal((await report()).length, 24)
  await click('Edit comparison')
  await click('Swap files')
  await toggle('Match entire rows')
  await click('Compare')
  assert.equal((await report()).filter((r) => r.Status === 'Added').length, 24)
  console.log('PASS all pages and full row mode after swapping sources')
  await page.setViewportSize({ width: 350, height: 800 })
  for (const lang of ['de', 'fr', 'es', 'ja']) {
    await open(lang)
    await setup()
    await click('Compare')
    await panel.waitFor()
    await shot('diff-' + lang)
    await select('Report', 'Row summary')
    const items = await report()
    assert.deepEqual(
      items.map((r) => r.Status),
      ['Changed', 'Removed', 'Added'],
    )
  }
  assert.deepEqual(errors, [])
  console.log('PASS five languages, narrow screens and no outbound data')
} catch (e) {
  console.log(errors, (await scope.innerText()).slice(0, 800))
  throw e
} finally {
  await browser.close()
}
