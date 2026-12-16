import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const context = await browser.newContext({ viewport: { width: 1250, height: 850 } })
const page = await context.newPage()
page.setDefaultTimeout(14000)
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.context().route('**/*', (route) => {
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
  if (!data) return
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
async function shot(name) {
  if (process.env.YM_SHOTS)
    await dialog.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}

const fixture =
  'ID,Country,Role,Name,Rate\nL1,France,Founder,José,2\nL2,Germany,CEO,Jose,4\nL3,France,Analyst,Josef,8\nL4,USA,Founder,Sam,0'
const field = (name, i = 0) => scope.getByLabel(tr(name), { exact: true }).nth(i)

const dialog = scope.getByRole('dialog')
const inside = (key) => dialog.getByRole('button', { name: tr(key), exact: true })
const fill = (name, value) =>
  dialog.getByRole('textbox', { name: tr(name), exact: true }).fill(value)
const go = async (name) => {
  await inside(name).click()
  await idle()
}
const record = (name) =>
  dialog.locator('article').filter({ has: page.getByRole('button', { name, exact: true }) })
const menu = (name, label) =>
  record(name)
    .getByRole('button', { name: tr(label), exact: true })
    .click()
const directory = async () => {
  await scope
    .locator('.stLocalTools')
    .getByRole('button', { name: tr('Saved collections') })
    .click()
  await idle()
}
const save = async (name, folder) => {
  await click('Save collection')
  await fill('Collection name', name)
  if (folder) await fill('Folder (optional)', folder)
  await go('Save collection')
  await dialog.waitFor({ state: 'hidden' })
}
const load = async (name) => {
  await directory()
  await go(name)
  await grid.waitFor()
}
try {
  await open()
  assert(
    !(await page.evaluate(async () => await indexedDB.databases())).some(
      (d) => d.name === 'yepmix-editor',
    ),
  )
  await select('Action', 'Filter')
  await select('Column', 'Country')
  await field('Value').fill('France')
  await click('Show matches')
  await scope.locator('summary').filter({ hasText: 'Saved filters' }).click()
  await field('Filter name').fill('Paris')
  await click('Save filter')
  await save('Contacts', 'Sales')
  await page.reload({ waitUntil: 'networkidle' })
  await load('Contacts')
  assert.equal((await csv('Download')).length, 4)
  await select('Action', 'Filter')
  await select('Saved filters', 'Paris')
  await click('Show matches')
  assert.deepEqual(
    (await csv('Export matches')).map((r) => r.ID),
    ['L1', 'L3'],
  )
  await directory()
  await menu('Contacts', 'Clone collection')
  await fill('Collection name', 'Template')
  await fill('Folder (optional)', 'Sales / 2026')
  await dialog.getByRole('checkbox', { name: 'Copy rows' }).uncheck()
  await go('Clone collection')
  await menu('Contacts', 'Clone collection')
  await fill('Collection name', 'Snapshot')
  await dialog.getByRole('checkbox', { name: 'Copy saved filters' }).uncheck()
  await go('Clone collection')
  await menu('Snapshot', 'Rename or move')
  await fill('Collection name', 'Backup')
  await fill('Folder (optional)', 'Archive')
  await go('Rename or move')
  await shot('local-library')
  await go('Template')
  assert.equal(await grid.locator('tbody tr').count(), 0)
  await click('New record')
  await fill('ID', 'NEW')
  await go('Save and close')
  await select('Action', 'Filter')
  await select('Saved filters', 'Paris')
  await click('Save collection')
  await go('Update saved collection')
  await load('Backup')
  assert.equal((await csv('Download')).length, 4)
  await select('Action', 'Filter')
  assert.equal(await scope.getByRole('combobox', { name: 'Saved filters' }).count(), 0)
  await load('Template')
  assert.deepEqual(
    (await csv('Download')).map((r) => r.ID),
    ['NEW'],
  )
  console.log(
    'PASS opt-in storage, full table, saved filters, clone options, folder move and reopen',
  )
  const other = await page.context().newPage()
  await other.goto(base + '/csv-editor', { waitUntil: 'networkidle' })
  const otherClick = (name) => other.getByRole('button', { name, exact: true }).click()
  await otherClick('Saved collections')
  await otherClick('Template')
  await other.locator('.stGridView').waitFor()
  await click('Save collection')
  await go('Update saved collection')
  await otherClick('Save collection')
  await otherClick('Update saved collection')
  assert.match(await other.getByRole('dialog').getByRole('alert').innerText(), /another tab/)
  await other.close()
  await directory()
  await dialog.getByRole('checkbox', { name: 'Select folder · Sales', exact: true }).check()
  await go('Delete collections · 2')
  assert.match(await dialog.innerText(), /Template/)
  assert(await inside('Delete permanently').isDisabled())
  await go('Cancel')
  assert.equal(await dialog.locator('article').count(), 3)
  await dialog.getByRole('checkbox', { name: 'Select folder · Sales', exact: true }).check()
  await go('Delete collections · 2')
  await dialog.getByRole('checkbox').check()
  await go('Delete permanently')
  assert.equal(await dialog.locator('article').count(), 1)
  await page.reload({ waitUntil: 'networkidle' })
  await directory()
  assert.equal(await dialog.locator('article').count(), 1)
  await go('Backup')
  assert.equal((await csv('Download')).length, 4)
  console.log(
    'PASS stale write guard, confirmation, nested folder deletion and surviving collection',
  )
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang, null)
    await click('New collection')
    await fill('Collection name', lang)
    await fill('First column', 'SKU')
    await go('Create table')
    await click('New record')
    await fill('SKU', '0007')
    await go('Save and close')
    await save(lang, 'Mobile')
    await page.reload({ waitUntil: 'networkidle' })
    await directory()
    if (lang === 'de') await shot('local-de')
    await go(lang)
    assert.equal((await csv('Download'))[0].SKU, '0007')
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS empty tables, new records and real downloads in five languages at 320px without uploads',
  )
} catch (e) {
  console.error(errors, (await scope.innerText()).slice(0, 600))
  throw e
} finally {
  await browser.close()
}
