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
    'base.csv',
    'ID,Person,Cost,When,Opt\n001,Anna,"1,234.56",02/05/2023,Yes\n002,,bad,31/02/2023,No',
  ],
  [
    'update.csv',
    'Code,Person,City,Cost,When,Opt\n001,Ann,London,,,\n002,Bob,Bonn,,,\n003,Kai,Rome,0,01/01/2021,maybe',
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
  await click('Update from file')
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
const preview = async () => {
  await click('Preview changes')
  await scope.locator('.stStats[role=status]').waitFor()
}
const raw = async (label, value) => {
  await scope.getByRole('combobox', { name: tr(label), exact: true }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
  await idle()
}
const output = async () => {
  await select('Format', 'JSON')
  return JSON.parse((await file('Download')).toString())
}
try {
  await open()
  assert(await btn('Preview changes').isDisabled())
  await raw('Update key', 'Code')
  await preview()
  assert.equal((await csv('Download changes'))[0]['After · Person'], 'Anna')
  await select('For matching rows', 'Replace with non-empty values')
  assert.equal(await btn('Apply update').count(), 0)
  await toggle('Add unmatched rows')
  await preview()
  await shot('update-desktop')
  const log = await file('Download changes')
  await click('Apply update')
  assert.deepEqual(await file('Download changes'), log)
  const changed = await csv('Download')
  assert.deepEqual(
    changed.map((r) => [r.ID, r.Person, r.City]),
    [
      ['001', 'Ann', 'London'],
      ['002', 'Bob', 'Bonn'],
      ['003', 'Kai', 'Rome'],
    ],
  )
  await click('Undo')
  assert.equal((await csv('Download'))[0].Person, 'Anna')
  await click('Redo')
  assert.deepEqual(await csv('Download'), changed)
  await select('Action', 'Convert values')
  await raw('Column', 'Cost')
  await field('New column').fill('Amount')
  await preview()
  assert.equal((await csv('Download unmatched values'))[0].Value, 'bad')
  await field('New column').fill('AmountUSD')
  assert.equal(await btn('Apply conversion').count(), 0)
  await preview()
  await shot('convert-desktop')
  await click('Apply conversion')
  assert.deepEqual(
    (await output()).map((r) => r.AmountUSD),
    [1234.56, null, 0],
  )
  await raw('Column', 'When')
  await select('Convert to', 'Date only')
  await field('Input formats').fill('dd/MM/yyyy')
  await field('New column').fill('Day')
  await preview()
  await click('Apply conversion')
  assert.deepEqual(
    (await output()).map((r) => r.Day),
    ['2023-05-02', null, '2021-01-01'],
  )
  await raw('Column', 'Opt')
  await select('Convert to', 'Checkbox')
  await field('Unchecked values').fill('No')
  await field('New column').fill('Enabled')
  await preview()
  await click('Apply conversion')
  const values = await output()
  assert.deepEqual(
    values.map((r) => r.Enabled),
    [true, false, null],
  )
  assert.equal(values[0].ID, '001')
  await select('Format', 'Excel')
  const ws = read(await file('Download'), { cellDates: true }).Sheets.Data
  assert.equal(ws.G2.v, 1234.56)
  assert.equal(ws.H2.t, 'd')
  assert.equal(ws.I2.v, true)
  assert.equal(ws.I3.v, false)
  const recipe = await file('Save steps')
  await scope.getByRole('checkbox', { name: 'Enabled 2' }).click()
  await idle()
  assert.equal((await output())[1].Enabled, true)
  assert(await btn('Save steps').isDisabled())
  await open()
  await click('Open base without updates')
  await scope
    .locator('input[type=file]')
    .setInputFiles({ name: 'recipe.json', mimeType: 'application/json', buffer: recipe })
  await idle()
  assert.deepEqual(await output(), values)
  await open('en', [fixture[0], ['base.csv', 'ID,Person\n002,Bob\n002,Bill\n,Tim']])
  await click('Preview changes')
  const issues = await csv('Download key issues')
  assert.equal(issues.length, 3)
  assert.equal(issues[0].File, '2. base.csv')
  assert.equal(await btn('Apply update').count(), 0)
  await open('en', [
    ['refresh.csv', 'ID,Area,Total,Ignore\n1,a,"2.234,50",note\n1,b,wrong,note'],
    ['sales.csv', 'ID,Area,Cost\n1,a,\n1,b,'],
  ])
  await raw('Base file', '2. sales.csv')
  await click('Add key')
  await raw('Destination column · Total', 'Cost')
  await select('Destination column · Ignore', 'Skip column')
  await preview()
  await click('Apply update')
  assert.deepEqual(await csv('Download'), [
    { ID: '1', Area: 'a', Cost: '2.234,50' },
    { ID: '1', Area: 'b', Cost: 'wrong' },
  ])
  await select('Action', 'Convert values')
  await raw('Column', 'Cost')
  await select('Decimal separator', 'Comma (1.234,56)')
  await toggle('Write to existing column')
  await preview()
  await click('Apply conversion')
  assert.deepEqual(
    (await output()).map((x) => x.Cost),
    [2234.5, 'wrong'],
  )
  await page.setViewportSize({ width: 320, height: 740 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await raw('Update key', 'Code')
    await preview()
    await shot('update-' + lang)
    await click('Apply update')
    await select('Action', 'Convert values')
    await raw('Column', 'Cost')
    await field('New column').fill('Amount')
    await preview()
    await shot('convert-' + lang)
    await click('Apply conversion')
    assert.equal((await output())[0].Amount, 1234.56)
    console.log(lang, 'OK')
  }
  assert.deepEqual(errors, [])
  console.log('Local file updates, conversions, exports, recipes and mobile layouts passed')
} finally {
  await browser.close()
}
