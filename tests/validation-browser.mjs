import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import Papa from 'papaparse'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const page = await browser.newPage({ viewport: { width: 1250, height: 850 } })
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/*', (route) => {
  if (route.request().method() === 'GET') return route.continue()
  errors.push('Unexpected request ' + route.request().method())
  return route.abort()
})
let messages = {}
const tr = (k) => messages[k] ?? k
const studio = page.locator('.studio')
const reports = studio.locator('.stReports')
const preview = studio.locator('.stValidationSummary').first()
const btn = (name) => studio.getByRole('button', { name: tr(name), exact: true })
const field = (name) => studio.getByLabel(tr(name), { exact: true })
const option = async (label, value, raw = false) => {
  await studio.getByRole('combobox', { name: tr(label), exact: true }).click()
  await page.getByRole('option', { name: raw ? value : tr(value), exact: true }).click()
}
const fit = async () => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
}
async function idle() {
  await studio.locator('fieldset:not([disabled])').waitFor()
  assert.deepEqual(await studio.locator('[role=alert]').allInnerTexts(), [])
  await fit()
}
async function click(name) {
  await btn(name).click()
  await idle()
}
async function download(name, expected) {
  const [download] = await Promise.all([page.waitForEvent('download'), btn(name).click()])
  if (expected) assert.equal(download.suggestedFilename(), expected)
  assert.equal(await download.failure(), null)
  return readFile(await download.path())
}
const records = (buffer) => Papa.parse(buffer.toString(), { header: true }).data
const snap = async (name) => {
  if (process.env.YM_SHOTS)
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}
const sample =
  'ID,Price,City\n001,100,Paris\n002,bad,Boston\n003,9.5,London\n004,12,Paris\n005,,Berlin'
async function open(lang = 'en', slug = 'csv-editor') {
  messages =
    lang === 'en'
      ? {}
      : JSON.parse(
          await readFile(new URL('../src/locales/' + lang + '.json', import.meta.url), 'utf8'),
        ).messages
  await page.goto(base + (lang === 'en' ? '' : '/' + lang) + '/' + slug)
  if (slug !== 'csv-editor')
    await page.getByRole('button', { name: tr('Advanced'), exact: true }).click()
  await studio
    .locator('input[type=file]')
    .setInputFiles({ name: 'local.csv', mimeType: 'text/csv', buffer: Buffer.from(sample) })
  await studio.locator('.stGridView').waitFor()
  await idle()
  await option('Action', 'Data validation')
  await option('Column', 'Price', true)
  await idle()
}
async function checkSnapshots() {
  await option('Data type', 'Decimal number')
  await option('Condition', 'Between')
  await field('Lower bound').fill('10')
  await field('Upper bound').fill('100')
  await option('On failure', 'Replace value')
  await field('Replace with').fill('20')
  await field('Skip blanks').check()
  assert.ok(await btn('Apply').isDisabled())
  await click('Preview changes')
  await preview.waitFor()
  assert.equal(await preview.locator('.stFailed b').innerText(), '2')
  assert.equal(await preview.locator('.stPreview span').count(), 2)
  assert.ok((await studio.locator('tbody').first().innerText()).includes('bad'))
  await field('Lower bound').fill('9')
  assert.ok(await btn('Apply').isDisabled())
  await click('Preview changes')
  assert.equal(await preview.locator('.stFailed b').innerText(), '1')
  await fit()
}
try {
  await open()
  await checkSnapshots()
  await snap('validation-desktop')
  await click('Apply')
  await reports.waitFor()
  const first = await download('Download report', 'validationfailures.csv')
  assert.deepEqual(
    records(first).map((r) => [r.Row, r.Column, r['Original value'], r.Replacement]),
    [['2', 'Price', 'bad', '20']],
  )
  assert.deepEqual(
    records(await download('Download')).map((r) => r.Price),
    ['100', '20', '9.5', '12', ''],
  )
  await option('Column', 'City', true)
  await option('Data type', 'List of values')
  await studio.locator('textarea').fill('Paris\nLondon')
  await option('On failure', 'Remove row')
  await click('Preview changes')
  assert.equal(await preview.locator('.stFailed b').innerText(), '2')
  await click('Apply')
  assert.equal(await reports.locator('details').count(), 2)
  const all = await download('Download report', 'validationfailures.csv')
  assert.deepEqual(
    records(all).map((r) => [r.Rule, r.Row, r['Original value']]),
    [
      ['1', '2', 'bad'],
      ['2', '2', 'Boston'],
      ['2', '5', 'Berlin'],
    ],
  )
  const second = await download('Download report #2', 'validationfailures-2.csv')
  assert.equal(records(second).length, 2)
  const result = await download('Download')
  assert.deepEqual(
    records(result).map((r) => r.ID),
    ['001', '003', '004'],
  )
  const recipe = await download('Save steps')
  assert.ok(!recipe.toString().includes('bad'))
  await click('Undo')
  assert.equal(await reports.locator('details').count(), 1)
  assert.deepEqual(await download('Download report'), first)
  await click('Redo')
  assert.deepEqual(await download('Download report'), all)
  await open()
  await studio
    .locator('input[type=file]')
    .setInputFiles({ name: 'validation.json', mimeType: 'application/json', buffer: recipe })
  await reports.waitFor()
  await idle()
  assert.deepEqual(await download('Download report'), all)
  assert.deepEqual(await download('Download'), result)
  console.log(
    'PASS preview invalidation, replacement, removal, aggregate and per-rule reports, undo, redo, saved steps',
  )
  await open('en', 'split-csv-by-column')
  await click('Apply')
  assert.equal(records(await download('Download report')).length, 3)
  await click('Undo')
  assert.equal(await reports.count(), 0)
  await option('On failure', 'Clear value')
  await click('Preview changes')
  await click('Apply')
  assert.equal((await studio.locator('tbody').first().innerText()).includes('bad'), false)
  console.log('PASS Advanced report-only validation and clearing cells')
  await page.setViewportSize({ width: 320, height: 770 })
  for (const lang of ['en', 'de', 'es', 'fr', 'ja']) {
    await open(lang)
    await checkSnapshots()
    await click('Apply')
    await reports.waitFor()
    await fit()
    if (lang === 'de') await snap('validation-de')
    assert.equal(records(await download('Download report')).length, 1)
  }
  assert.deepEqual(errors, [])
  console.log('PASS five localized mobile flows at 320px, no POST requests')
} catch (e) {
  console.log(errors, (await studio.allInnerTexts()).join('').slice(-900))
  throw e
} finally {
  await browser.close()
}
