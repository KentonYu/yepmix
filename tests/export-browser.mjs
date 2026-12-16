import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'
import { read, utils } from '@e965/xlsx'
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
  await scope
    .locator('.stExport')
    .getByRole('combobox', { name: tr(label), exact: true })
    .click()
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

const fixture = [
  [
    'contacts.csv',
    'ID,First name,Last name,Team,Phone,Company,Email,Notes\n003,Ada,Lovelace,East,0012,"L, Inc",ada@example.org,"line 1\nline 2"\n001,Zoë,A,West,+3312,,,ok\n002,明,林,East,+8612,,,ok',
  ],
]
const box = scope.locator('.stExport')
const check = (i) =>
  scope
    .locator('.stGridView')
    .getByRole('checkbox', { name: String(i), exact: true })
    .check()
const shot = async (name) => {
  if (process.env.YM_SHOTS)
    await box.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png' })
}
try {
  await page
    .context()
    .grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin })
  await open('en', [
    [
      'tags.csv',
      'Tags,Amount,Team\n"Blue;red;blue",0.1,One\nred,0.2,One\n,0,Two\n=SUM(A1),oops,Two',
    ],
  ])
  const calc = scope.locator('.stCalc')
  await calc.locator('summary').click()
  const analyze = async (col) => {
    await calc.getByRole('combobox', { name: 'Analyze column' }).click()
    await page.getByRole('option', { name: col, exact: true }).click()
  }
  await analyze('Tags')
  await calc.getByRole('textbox').fill(';')
  await calc.getByRole('checkbox', { name: 'Case sensitive' }).uncheck()
  await click('Calculate')
  const readClip = () => page.evaluate(() => navigator.clipboard.readText())
  await click('Copy values and counts')
  await calc.getByRole('status').waitFor()
  assert.deepEqual((await readClip()).split(/\r?\n/), [
    'blue\t2',
    'red\t2',
    '\t1',
    '"\'=sum(a1)"\t1',
  ])
  await click('Copy comma-separated values')
  await page.waitForFunction(async () =>
    (await navigator.clipboard.readText()).startsWith('blue,red,'),
  )
  await analyze('Amount')
  await click('Calculate')
  assert.match(await calc.locator('.stStats').innerText(), /Sum\s+0.3/)
  const filter = scope.getByRole('searchbox', { name: 'Search', exact: true })
  await filter.fill('One')
  await filter.press('Enter')
  await idle()
  assert.equal(await calc.locator('.stStats').count(), 0)
  await click('Calculate')
  assert.match(await calc.locator('.stStats').innerText(), /Average\s+0.15/)
  await check(1)
  assert.equal(await calc.locator('.stStats').count(), 0)
  await click('Calculate')
  assert.match(await calc.locator('.stStats').innerText(), /Average\s+0.1\b/)
  console.log('PASS frequency clipboard, tags, numeric stats, filtering and selected rows')

  await open()
  await click('Sort · ID')
  await box.locator('summary').click()
  const offset = box.getByRole('spinbutton', { name: 'Rows to skip' })
  await offset.fill('3')
  assert(await btn('Download').isDisabled())
  await offset.fill('1')
  await box.getByRole('spinbutton', { name: 'Maximum rows' }).fill('1')
  assert.deepEqual(
    (await csv('Download')).map((r) => r.ID),
    ['002'],
  )
  await box.getByRole('checkbox', { name: 'Keep current sort order' }).uncheck()
  assert.deepEqual(
    (await csv('Download')).map((r) => r.ID),
    ['001'],
  )
  await box.getByRole('checkbox', { name: 'Keep current sort order' }).check()
  const search = scope.getByRole('searchbox', { name: 'Search', exact: true })
  await search.fill('East')
  await search.press('Enter')
  await idle()
  await select('Rows to export', 'Matching rows')
  await select('Format', 'Excel')
  const workbook = read(await file('Download'))
  assert.deepEqual(
    utils.sheet_to_json(workbook.Sheets.Data).map((r) => r.ID),
    ['002', '003'],
  )
  await select('Format', 'vCard (.vcf)')
  await click('Add custom field')
  await select('Source column', 'ID')
  await box.getByRole('textbox', { name: 'Custom field (X-)' }).fill('client')
  await shot('export-contacts')
  const cards = (await file('Download')).toString()
  assert.deepEqual(cards.match(/FN:.+/g), ['FN:明 林', 'FN:Ada Lovelace'])
  assert(cards.includes('TEL;VALUE=text:0012\r\n'))
  assert(cards.includes('X-CLIENT:003\r\n'))
  assert(cards.includes('NOTE:line 1\\nline 2\r\n'))
  await check(1)
  await select('Rows to export', 'Selected rows')
  assert.deepEqual((await file('Download')).toString().match(/FN:.+/g), ['FN:Ada Lovelace'])
  await click('Clear selection')
  assert(await btn('Download').isDisabled())
  await select('Rows to export', 'Matching rows')
  await click('Clear view')
  assert(await btn('Download').isDisabled())
  await select('Rows to export', 'All rows')
  assert(await btn('Download').isEnabled())
  await open('en', [['empty.csv', 'Name,Backup\nGood,A\n,B']])
  await select('Format', 'vCard (.vcf)')
  await btn('Download').click()
  assert.match(await box.getByRole('alert').innerText(), /Record 2/)
  await select('Full name', 'Backup')
  assert.match((await file('Download')).toString(), /FN:B\r\n/)
  await page.setViewportSize({ width: 375, height: 800 })
  for (const lang of ['de', 'fr', 'es', 'ja']) {
    await open(lang)
    await select('Format', 'vCard (.vcf)')
    await shot('export-' + lang)
    await calc.locator('summary').click()
    await click('Calculate')
    await calc.locator('.stStats').waitFor()
    if (process.env.YM_SHOTS)
      await calc.screenshot({ path: process.env.YM_SHOTS + '/stats-' + lang + '.png' })
    assert.equal((await file('Download')).toString().match(/BEGIN:VCARD/g).length, 3)
    await idle()
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS export scope, CSV bounds, sorting, Excel, contact fields, retries, selection and mobile locales',
  )
} catch (e) {
  console.log(errors, await box.allInnerTexts())
  throw e
} finally {
  await browser.close()
}
