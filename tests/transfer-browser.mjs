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
  await page.getByRole('option', { name: value, exact: true }).click()
  await idle()
}
async function open(lang = 'en', data) {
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

const checkbox = (name) => scope.getByRole('checkbox', { name: tr(name), exact: true })
async function begin(name) {
  await click('Select all matches')
  await click('Copy or move')
  await select('Destination collection', name)
}
try {
  await open('en', 'ID,Full\n001,Existing')
  await click('Manage columns')
  await checkbox('Require unique values').check()
  await click('Check all rows')
  await click('Save columns')
  await save('Destination')
  await open('en', 'ID,Person\n001,Duplicate\n002,Anna\n003,Bob')
  await save('Source')
  await begin('Destination')
  await checkbox('Move instead of copying').check()
  assert(await inside('Preview transfer').isDisabled())
  await select('Map to · Person', 'Full')
  await go('Preview transfer')
  const report = await csv('Download issues')
  assert.deepEqual(report, [{ Row: '1', Column: 'ID', Value: '001', Issue: 'Duplicate key' }])
  assert(await inside('Move rows · 2').isDisabled())
  await checkbox('Skip conflicts and keep those rows in the source').check()
  await shot('transfer')
  await go('Move rows · 2')
  await btn('Open destination').waitFor()
  assert.deepEqual(await csv('Download'), [{ ID: '001', Person: 'Duplicate' }])
  assert(await btn('Undo').isDisabled())
  await click('Open destination')
  assert.deepEqual(await csv('Download'), [
    { ID: '001', Full: 'Existing' },
    { ID: '002', Full: 'Anna' },
    { ID: '003', Full: 'Bob' },
  ])
  await page.reload({ waitUntil: 'networkidle' })
  await load('Source')
  assert.deepEqual(await csv('Download'), [{ ID: '001', Person: 'Duplicate' }])
  await load('Destination')
  assert.equal((await csv('Download')).length, 3)
  console.log(
    'PASS renamed fields, unique conflict review, skipped source, destination counts and persisted move',
  )
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang, 'ID,Person,Private\n0' + lang + ',A,no')
    await save('List-' + lang)
    await begin('Destination')
    await select(tr('Map to') + ' · Person', 'Full')
    await go('Preview transfer')
    if (lang === 'de') await shot('transfer-de')
    await go(tr('Copy rows') + ' · 1')
    assert.equal((await csv('Download'))[0].Private, 'no')
    await click('Open destination')
    assert.deepEqual((await csv('Download')).at(-1), { ID: '0' + lang, Full: 'A' })
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS copies exclude skipped fields, retain originals and open target in five languages at 320px',
  )
} catch (e) {
  console.error(errors, (await scope.innerText()).slice(-780))
  throw e
} finally {
  await browser.close()
}
