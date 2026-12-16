import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'
import { write, utils } from '@e965/xlsx'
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
  ['before.csv', 'Order ID,Price,Active,Note\n001,12,Yes,test\n002,14,No,old'],
  ['after.csv', 'order_id,Cost,active\n003,6.3,1\n004,=bad,maybe'],
]
async function open(lang = 'en', source = fixture, review = true) {
  labels =
    lang === 'en'
      ? {}
      : JSON.parse(
          await readFile(new URL('../src/locales/' + lang + '.json', import.meta.url), 'utf8'),
        ).messages
  await page.goto(base + (lang === 'en' ? '' : '/' + lang) + '/csv-editor', {
    waitUntil: 'networkidle',
  })
  if (review) await toggle('Review columns before import')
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
  await scope.locator(review ? '.stImportMap' : '.stGridView').waitFor()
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
    await scope.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}

const field = (k) => scope.getByRole('textbox', { name: tr(k), exact: true })
const toggle = (k) => scope.getByRole('checkbox', { name: tr(k), exact: true }).click()
const raw = async (label, value) => {
  await scope.getByRole('combobox', { name: tr(label), exact: true }).click()
  await page.getByRole('option', { name: value, exact: true }).click()
  await idle()
}
const output = async () => {
  await select('Format', 'JSON')
  return JSON.parse((await file('Download')).toString())
}

const item = (name) =>
  scope.locator('.stMapItem').filter({ has: scope.page().getByText(name, { exact: true }).first() })
const apply = async (n) => click(tr('Import') + ' · ' + n)
try {
  await open()
  await raw('Map to · Note', 'Skip column')
  await item('Price').getByRole('textbox').fill('Total')
  await raw('File', '2. after.csv')
  assert.equal(
    await scope.getByRole('combobox', { name: 'Map to · order_id' }).innerText(),
    'Order ID',
  )
  await raw('Map to · Cost', 'Total')
  await toggle('Source file')
  await click('Preview import')
  await shot('import-review')
  const issues = await csv('Download issues')
  assert.deepEqual(
    issues.map((r) => [r.File, r.Row, r.Destination, r.Value]),
    [
      ['after.csv', '2', 'Total', "'=bad"],
      ['after.csv', '2', 'Active', 'maybe'],
    ],
  )
  await toggle('Skip rows with invalid values')
  assert.equal(await btn('Download issues').count(), 0)
  await click('Preview import')
  await apply(3)
  assert.deepEqual(await output(), [
    { 'Order ID': '001', Total: 12, Active: true, 'Source file': 'before.csv' },
    { 'Order ID': '002', Total: 14, Active: false, 'Source file': 'before.csv' },
    { 'Order ID': '003', Total: 6.3, Active: true, 'Source file': 'after.csv' },
  ])
  await scope.getByRole('checkbox', { name: 'Active 2' }).click()
  await idle()
  await click('Undo')
  assert.equal((await output())[1].Active, false)
  await click('Redo')
  assert.equal((await output())[1].Active, true)
  page.once('dialog', (d) => d.dismiss())
  await click('Import settings')
  assert.equal((await output())[1].Active, true)
  page.once('dialog', (d) => d.accept())
  await click('Import settings')
  await click('Preview import')
  await apply(3)
  assert.equal((await output())[1].Active, false)
  console.log(
    'PASS shared mapping, issue CSV, excluded rows, JSON download, edits, undo and reimport',
  )
  await open('en', [fixture[0]], false)
  await click('Import settings')
  await item('Price').getByRole('combobox').click()
  await page.getByRole('option', { name: 'Text', exact: true }).click()
  await click('Preview import')
  await apply(2)
  assert.equal((await output())[0].Price, '12')
  const book = utils.book_new()
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['ID', 'A'],
      ['007', 5],
    ]),
    'First',
  )
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['Code', 'Qty'],
      ['008', 22],
    ]),
    'Second',
  )
  for (const bookType of ['xls', 'xlsx', 'xlsb', 'xlsm', 'ods']) {
    await open('en', [['test.' + bookType, write(book, { type: 'array', bookType })]])
    await click('Preview import')
    await raw('Sheet', 'Second')
    await click('Preview import')
    await apply(1)
    assert.deepEqual(await output(), [{ Code: '008', Qty: 22 }])
  }
  console.log('PASS quick import, changing types, XLS, XLSX, XLSB, XLSM, ODS, changing sheets')
  await page.setViewportSize({ width: 320, height: 800 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang, [['mixed.csv', 'ID,Active,Ignore\n009,Yes,x\n010,maybe,y']])
    await item('Ignore').getByRole('checkbox').click()
    await item('Active').getByRole('combobox').click()
    await page.getByRole('option', { name: tr('Checkbox'), exact: true }).click()
    await click('Preview import')
    if (lang === 'de') await shot('import-de')
    await apply(2)
    assert.deepEqual(await output(), [
      { ID: '009', Active: true },
      { ID: '010', Active: 'maybe' },
    ])
  }
  assert.deepEqual(errors, [])
  console.log('PASS retained mixed values and leading zeros, five languages at 320px, no uploads')
} finally {
  await browser.close()
}
