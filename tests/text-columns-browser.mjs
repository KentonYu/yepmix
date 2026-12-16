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
const grid = scope.locator('.stGridView')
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
  await page
    .getByRole('option', { name: label === 'Column' ? value : tr(value), exact: true })
    .click()
  await idle()
}
async function open(lang = 'en', data = fixture) {
  labels =
    lang === 'en'
      ? {}
      : JSON.parse(
          await readFile(new URL('../src/locales/' + lang + '.json', import.meta.url), 'utf8'),
        ).messages
  await page.goto(base + (lang === 'en' ? '' : '/' + lang) + '/csv-editor', {
    waitUntil: 'networkidle',
  })
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    btn('Choose files').click(),
  ])
  await chooser.setFiles({ name: 'leads.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
  await grid.waitFor()
  await idle()
}
async function file(label) {
  const [download] = await Promise.all([page.waitForEvent('download'), btn(label).first().click()])
  assert.equal(await download.failure(), null)
  return readFile(await download.path())
}
const csv = async (k) => Papa.parse((await file(k)).toString(), { header: true }).data

const fixture =
  'Given,Middle,Family,Interests,Text,Existing\nAda,,Lovelace,"Math, Art; Math",Ask @ada and @zoë #Paris,old\n名,名,林,Art;音楽,test@example.org,keep\nAnn,E,Smith,Math,#Hi #World,last'
const toggle = (k) => scope.getByRole('checkbox', { name: tr(k), exact: true }).click()
const plan = scope.locator('.stTextPlan')
const shot = async (name) => {
  if (process.env.YM_SHOTS)
    await plan.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png' })
}
const preview = async () => {
  await click('Preview changes')
  await plan.locator('tbody').waitFor()
}
const rows = () => csv('Download')
try {
  await open()
  await select('Action', 'Join columns')
  await click('Add source column')
  await toggle('Remove repeated values')
  await preview()
  assert.match(await plan.innerText(), /Ada Lovelace/)
  await click('Move up · Family')
  assert.equal(await btn('Apply').count(), 0)
  await select('Separator', 'Custom')
  await plan.getByLabel('Custom').fill(' / ')
  await preview()
  await plan.getByLabel('Column name').fill('Contact')
  await shot('text-join')
  await click('Apply')
  assert.deepEqual(
    (await rows()).map((r) => r.Contact),
    ['Ada / Lovelace', '名 / 林', 'Ann / Smith / E'],
  )
  const recipe = await file('Save steps')
  await click('Undo')
  assert(!('Contact' in (await rows())[0]))
  await scope
    .locator('input[type=file]')
    .setInputFiles({ name: 'recipe.json', mimeType: 'application/json', buffer: recipe })
  await idle()
  assert.equal((await rows())[0].Contact, 'Ada / Lovelace')
  console.log('PASS ordered text merge, preview invalidation and recipe recovery')
  await select('Action', 'Split into columns')
  await select('Column', 'Interests')
  await toggle('Map split columns')
  await click('Add separator')
  await plan.getByLabel('Separator', { exact: true }).nth(1).fill(';')
  await toggle('One column per distinct term')
  await preview()
  assert.equal(await plan.locator('.stTarget').count(), 3)
  await shot('text-split')
  await click('Apply')
  const table = await rows()
  assert.deepEqual(
    table.map((r) => [r.Math, r.Art, r['音楽']]),
    [
      ['Math', 'Art', ''],
      ['', 'Art', '音楽'],
      ['Math', '', ''],
    ],
  )
  console.log('PASS mapped terms across two separators')
  await select('Action', 'Extract data')
  await select('Column', 'Text')
  await select('Extract', 'Mentions')
  await preview()
  await select('Destination column', 'Existing column')
  assert(await btn('Apply').isDisabled())
  await select('Existing column', 'Existing')
  await click('Apply')
  assert.deepEqual(
    (await rows()).map((r) => r.Existing),
    ["'@ada,@zoë", 'keep', 'last'],
  )
  await grid.getByRole('checkbox', { name: '3', exact: true }).check()
  await select('Extract', 'Hashtags')
  await preview()
  await plan.getByLabel('Column name').fill('Tags')
  await click('Apply')
  assert.deepEqual(
    (await rows()).map((r) => r.Tags),
    ['', '', '#Hi,#World'],
  )
  assert(await btn('Save steps').isDisabled())
  console.log('PASS mentions and tags, no-match retention, selected records only')
  await page.setViewportSize({ width: 350, height: 820 })
  for (const lang of ['de', 'fr', 'es', 'ja']) {
    await open(lang)
    await select('Action', 'Join columns')
    await click('Add source column')
    await preview()
    await shot('text-' + lang)
    assert(await plan.locator('.stBulkPreview').evaluate((el) => el.scrollWidth === el.clientWidth))
    await click('Apply')
    assert.equal((await rows())[0]['Given + Middle + Family'], 'Ada Lovelace')
    await select('Action', 'Extract data')
    await select('Column', 'Text')
    await select('Extract', 'Hashtags')
    await preview()
    await idle()
  }
  assert.deepEqual(errors, [])
  console.log('PASS five locales, mobile and local-only requests')
} catch (e) {
  console.log(errors, (await scope.innerText()).slice(0, 500))
  throw e
} finally {
  await browser.close()
}
