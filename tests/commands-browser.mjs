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

const search = dialog.getByRole('combobox')
async function command(query) {
  await page.keyboard.press('Control+k')
  await search.fill(query)
  await search.press('Enter')
  await search.waitFor({ state: 'hidden' })
}
try {
  await open('en', null)
  await page.keyboard.press('n')
  await fill('Collection name', 'Test')
  await dialog.getByRole('textbox', { name: 'Collection name' }).press('n')
  assert.equal(await dialog.getByRole('textbox', { name: 'Collection name' }).inputValue(), 'Testn')
  await fill('First column', 'Item')
  await go('Create table')
  await grid.waitFor()
  await command('new record')
  await fill('Item', 'New')
  await go('Save and close')
  await command('new record')
  await fill('Item', 'Other')
  await go('Save and close')
  await command('undo')
  await grid.locator('tbody tr').nth(1).waitFor({ state: 'hidden' })
  assert.deepEqual(await csv('Download'), [{ Item: 'New' }])
  await command('redo')
  await grid.locator('tbody tr').nth(1).waitFor()
  assert.equal((await csv('Download')).length, 2)
  await command('search')
  const fieldSearch = grid.getByRole('searchbox')
  await fieldSearch.press('n')
  assert.equal(await fieldSearch.inputValue(), 'n')
  assert.equal(await dialog.count(), 0)
  await fieldSearch.fill('')
  await grid.getByRole('button', { name: 'Item 1', exact: true }).focus()
  await page.keyboard.press('Meta+k')
  await search.fill('zzzz')
  await dialog.getByText('No results').waitFor()
  await search.fill('column')
  await search.press('ArrowDown')
  assert.equal(await search.getAttribute('aria-activedescendant'), 'command-1')
  await search.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await command('save collection')
  await go('Save collection')
  await dialog.waitFor({ state: 'hidden' })
  console.log(
    'PASS Ctrl and Cmd, arrows, focus guards, new collection, new records, undo, redo and saving',
  )
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await click('Commands')
    await search.fill(tr('Filter'))
    if (lang === 'de') await shot('commands-de')
    await dialog.getByRole('option', { name: tr('Filter'), exact: true }).click()
    await btn('Show matches').waitFor()
    await field('Value').fill('L2')
    await click('Show matches')
    assert.deepEqual(
      (await csv('Export matches')).map((r) => r.ID),
      ['L2'],
    )
  }
  assert.deepEqual(errors, [])
  console.log('PASS localized commands run filters and download results at 320px, no external data')
} finally {
  await browser.close()
}
