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
  await toggle('Review columns before import')
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    btn('Choose files').click(),
  ])
  await chooser.setFiles({ name: 'leads.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
  await scope.locator('.stDateMap').waitFor()
  await select('Created at', 'Origin')
  await click('Preview import')
  assert.equal((await csv('Download issues'))[0].Value, 'bad')
  await click(tr('Import') + ' · 3')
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

const fixture = 'ID,Name,Origin\n01,Amy,2020-01-02T05:00+05:00\n02,Bob,2022-03-04\n03,Sam,bad'
const field = (name, i = 0) => scope.getByLabel(tr(name), { exact: true }).nth(i)

const dialog = scope.getByRole('dialog')
const inside = (key) => dialog.getByRole('button', { name: tr(key), exact: true })
const fill = (name, value) =>
  dialog.getByRole('textbox', { name: tr(name), exact: true }).fill(value)
const go = async (name) => {
  await inside(name).click()
  await idle()
}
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

const toggle = (k) => scope.getByRole('checkbox', { name: tr(k), exact: true }).click()
async function dates() {
  const include = scope.getByRole('checkbox', {
    name: tr('Include record dates (UTC)'),
    exact: true,
  })
  if (!(await include.isChecked())) await include.click()
  return csv('Download')
}
try {
  await open()
  const raw = await csv('Download')
  assert.equal(raw[0]['Created At'], undefined)
  const initial = await dates()
  assert.equal(initial[0]['Created At'], '2020-01-02T00:00:00.000Z')
  assert.equal(initial[1]['Created At'], '2022-03-04T00:00:00.000Z')
  assert.equal(initial[2]['Created At'], initial[2]['Updated At'])
  await toggle('Record dates')
  assert.equal(await grid.locator('td time').count(), 6)
  await click('Edit record · 1')
  assert.equal(
    await dialog.locator('time').first().getAttribute('datetime'),
    initial[0]['Created At'],
  )
  await shot('dates-record')
  await page.keyboard.press('Escape')
  await grid.getByRole('button', { name: 'Name 1', exact: true }).click()
  await field('Edit cell').fill('Mia')
  await field('Edit cell').press('Enter')
  await idle()
  const edited = await dates()
  assert(edited[0]['Updated At'] > initial[0]['Updated At'])
  assert.deepEqual(edited.slice(1), initial.slice(1))
  await click('Undo')
  assert.deepEqual(await dates(), initial)
  await click('Redo')
  assert.deepEqual(await dates(), edited)
  await select('Action', 'Bulk edit')
  await select('Column', 'Name')
  await field('Value').fill('Mia')
  await click('Preview changes')
  await click('Apply (2)')
  const bulk = await dates()
  assert.deepEqual(bulk[0], edited[0])
  assert(bulk[1]['Updated At'] > edited[1]['Updated At'])
  assert.equal(bulk[1]['Created At'], initial[1]['Created At'])
  await click('Sort · ID')
  await click('Sort · ID')
  assert.deepEqual(await dates(), [...bulk].reverse())
  await save('Dated')
  await page.reload({ waitUntil: 'networkidle' })
  await load('Dated')
  assert.deepEqual(await dates(), bulk)
  console.log(
    'PASS creation dates, invalid fallback, record drawer, bulk no-ops, undo/redo, sort, export and reload',
  )
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await toggle('Record dates')
    await idle()
    assert.equal((await dates())[0]['Created At'], initial[0]['Created At'])
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS timestamp mapping and UTC CSVs in five languages on narrow screens without uploads',
  )
} catch (e) {
  console.error(errors, (await scope.innerText()).slice(0, 780))
  throw e
} finally {
  await browser.close()
}
