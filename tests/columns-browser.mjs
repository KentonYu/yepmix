import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'
import { read } from '@e965/xlsx'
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
const fixture = [
  [
    'items.csv',
    'ID,Contact,Cost,Live,Day,Secret,Team\n001,one@example.org,12.5,yes,2024-01-02,Private-A,East\n002,two@example.org,4,no,2024-01-03,Private-B,East\n003,three@example.org,0,,2024-02-29,Private-C,West',
  ],
]
async function open(lang = 'en', source = fixture) {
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
  await chooser.setFiles(
    source.map(([name, text]) => ({
      name,
      mimeType: name.endsWith('.xlsx')
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv',
      buffer: Buffer.from(text),
    })),
  )
  await scope.locator('.stGridView').waitFor()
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
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}

const field = (k) => scope.getByRole('textbox', { name: tr(k), exact: true })
const toggle = (k) => scope.getByRole('checkbox', { name: tr(k), exact: true }).click()

const panel = scope.locator('.stManager')
const grid = scope.locator('.stGridView')
const pick = (name) => panel.getByRole('button', { name, exact: true }).click()
const action = (label, name) => pick(tr(label) + ' · ' + name)
const preview = async () => {
  await click('Check all rows')
  await panel.getByRole('status').waitFor()
}
async function saveColumns() {
  await preview()
  await click('Save columns')
  await panel.waitFor({ state: 'hidden' })
}
async function invalidCell(name, value, expected) {
  await grid.getByRole('button', { name, exact: true }).click()
  await field('Edit cell').fill(value)
  await grid.getByRole('button', { name: 'Apply', exact: true }).click()
  await scope.getByRole('alert').waitFor()
  assert.match(await scope.getByRole('alert').innerText(), expected)
  await grid.getByRole('button', { name: 'Cancel', exact: true }).click()
}
try {
  await open()
  await click('Manage columns')
  await pick('Team')
  assert.equal(await btn('Manage columns').count(), 1)
  await toggle('Require unique values')
  await preview()
  assert.equal((await csv('Download issues')).length, 2)
  assert.equal(await btn('Save columns').count(), 0)
  await pick('ID')
  await toggle('Require unique values')
  assert.equal(await panel.getByRole('status').count(), 0)
  await field('Description').fill(
    'Order reference\n[Guide](https://example.org/help) [Skip](javascript:alert)',
  )
  await panel.getByRole('spinbutton', { name: 'Width in pixels' }).fill('236')
  for (const name of ['Live', 'Cost', 'Day', 'Contact']) {
    await pick(name)
    await click('Use suggestion')
  }
  await action('Hide column', 'Secret')
  await action('Move up', 'Team')
  await panel.getByRole('button', { name: 'Add column', exact: true }).click()
  await field('Column name').fill('Notes')
  await select('Data type', 'Long text')
  await preview()
  await shot('props-desktop')
  await click('Save columns')
  assert.equal(await grid.locator('th').count(), 8)
  assert.equal(await grid.locator('.stHeading').getByText('Secret').count(), 0)
  const notes = grid.locator('.stNote')
  await notes.hover()
  assert.equal(await notes.locator('a').count(), 1)
  assert.equal(await notes.locator('a').getAttribute('href'), 'https://example.org/help')
  assert.equal(await grid.locator('tbody a').first().getAttribute('href'), 'mailto:one@example.org')
  assert.equal(await grid.getByRole('checkbox', { name: 'Live 1' }).isChecked(), true)
  await grid.getByRole('button', { name: 'Day 2' }).click()
  assert.equal(await grid.locator('input[type=date]').inputValue(), '2024-01-03')
  await click('Cancel')
  const recipe = await file('Save steps')
  const all = await csv('Download')
  assert.equal(all[0].Secret, 'Private-A')
  await toggle('Export visible columns only')
  const small = await csv('Download')
  assert.deepEqual(Object.keys(small[0]), ['ID', 'Contact', 'Cost', 'Live', 'Day', 'Team', 'Notes'])
  assert.equal(small[0].ID, '001')
  await select('Format', 'Excel')
  const sheet = read(await file('Download'), { cellDates: true }).Sheets.Data
  assert.equal(sheet.C2.v, 12.5)
  assert.equal(sheet.D3.v, false)
  assert.equal(sheet.E4.t, 'd')
  assert(!JSON.stringify(sheet).includes('Private-'))
  await grid.getByRole('searchbox').fill('East')
  await grid.getByRole('searchbox').press('Enter')
  await btn('Export matches').waitFor()
  const matches = await csv('Export matches')
  assert.equal(matches.length, 2)
  assert(!Object.hasOwn(matches[0], 'Secret'))
  await click('Clear view')
  await invalidCell('ID 2', '001', /Duplicate key/)
  await invalidCell('Cost 1', 'USD', /column type/)
  await grid.getByRole('button', { name: 'Notes 1' }).click()
  await field('Edit cell').fill('One\nTwo')
  await field('Edit cell').press('Control+Enter')
  await idle()
  assert.equal((await csv('Download'))[0].Notes, 'One\nTwo')
  const handle = grid.locator('.stResize').first()
  await handle.scrollIntoViewIfNeeded()
  const before = await handle.boundingBox()
  await page.mouse.move(before.x + 3, before.y + 10)
  await page.mouse.down()
  await page.mouse.move(before.x + 63, before.y + 10, { steps: 6 })
  await page.mouse.up()
  await idle()
  assert(Math.abs((await grid.locator('th').nth(1).boundingBox()).width - 296) < 3)
  await click('Manage columns')
  await pick('Team')
  assert.equal(await btn('Manage columns').count(), 1)
  await click('Remove column')
  await preview()
  await click('Confirm deletion and save')
  assert.equal((await csv('Download'))[0].Team, undefined)
  await click('Undo')
  assert.equal((await csv('Download'))[0].Team, 'East')
  await open()
  await scope
    .locator('input[type=file]')
    .setInputFiles({ name: 'columns.json', mimeType: 'application/json', buffer: recipe })
  await grid.getByRole('checkbox', { name: 'Live 1' }).waitFor()
  assert.deepEqual(await csv('Download'), all)
  await click('Manage columns')
  await action('Show column', 'Secret')
  const rows = panel.locator('.stColumnRow')
  await rows.last().locator('.stGrip').dragTo(rows.first())
  assert.equal(await rows.first().locator('.stName').innerText(), 'Notes')
  await saveColumns()
  assert.equal(await grid.getByRole('button', { name: 'Secret 1' }).innerText(), 'Private-A')
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await click('Manage columns')
    await pick('Contact')
    await click('Use suggestion')
    await action('Hide column', 'Secret')
    await preview()
    await shot('props-' + lang)
    await click('Save columns')
    await toggle('Export visible columns only')
    assert.equal((await csv('Download'))[0].Secret, undefined)
    await idle()
    console.log(lang, 'OK')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Column properties, constraints, editing, resizing, exports, replay and mobile layouts passed',
  )
} catch (e) {
  await shot('props-error')
  throw e
} finally {
  await browser.close()
}
