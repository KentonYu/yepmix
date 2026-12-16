import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'
import { utils, write } from '@e965/xlsx'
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
const group = scope.locator('section.stGroup')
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
    'new.csv',
    'Work Email,Full Name,City\nj.d+job@googlemail.com,Jane,Paris\nnew@org.com,Bill,Bonn',
  ],
  [
    'contacts.csv',
    'Email Address,Name,Town\njd@gmail.com,Jenny,Paris\nj.d@gmail.com,J.,Rome\nfoo@org.com,Foo,Seoul',
  ],
  ['reference.csv', 'Email,Contact,Location\nfoo@org.com,Food,Seoul'],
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
  await click('Match across files')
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

async function inspect() {
  await select(tr('Matching') + ' · Work Email', 'Email')
  await click('Find overlaps')
  await group.waitFor()
}
try {
  await open('en', [
    ['one.csv', 'Key,Team\nAlpha,X'],
    ['two.csv', 'Key,Team\nAlphi,X'],
  ])
  await select('Matching · Key', 'Levenshtein')
  await scope.getByLabel('Column minimum (%) · Key', { exact: true }).fill('80')
  await click('Find overlaps')
  await group.waitFor()
  assert.match((await csv('Match crosswalk (1)'))[0]['Match reason'], /Levenshtein · minimum 80%/)
  console.log('PASS field cutoff in local cross-file reports')
  await open()
  await scope.getByRole('checkbox', { name: 'City' }).check()
  assert.ok(await btn('Find overlaps').isDisabled())
  await select('File 2 · City', 'Town')
  await select('File 3 · City', 'Location')
  await shot('cross-setup')
  await inspect()
  assert.deepEqual(
    (await csv('Detailed groups (4)')).map((r) => r['File ID']),
    ['1', '2', '2', '3'],
  )
  await click('Edit matching rules')
  await scope.getByRole('checkbox', { name: 'City' }).uncheck()
  await click('Find overlaps')
  assert.equal((await csv('Matched records (1)'))[0]['Match count'], '2')
  assert.deepEqual(
    (await csv('Match crosswalk (2)')).map((r) => r['Matched Row']),
    ['1', '2'],
  )
  assert.equal((await csv('Unmatched records (1)'))[0]['Full Name'], 'Bill')
  await select('Source file', '2. contacts.csv')
  assert.equal((await csv('Match crosswalk (3)')).length, 3)
  await click('Skip group')
  assert.equal((await csv('Needs review (2)'))[0].Status, 'Skipped')
  await select('Processing', 'Keep matches only in')
  assert.ok(await btn('Prepare copies').isDisabled())
  await click('Undo')
  await click('Prepare copies')
  assert.deepEqual(
    (await csv('Clean copy (1)')).map((r) => r.Name),
    ['Foo'],
  )
  assert.deepEqual(
    (await csv('Download changes (2)')).map((r) => r['Before · Name']),
    ['Jenny', 'J.'],
  )
  await shot('cross-clean')
  console.log(
    'PASS multi-key mapping, reconfiguration, all five result files, review gate and suppression',
  )
  await select('Processing', 'Manual merges only')
  await click('Merge here · 1. new.csv #1')
  await select('Column', 'Full Name')
  assert.equal(await btn('Prepare copies').isVisible(), false)
  await click('Jenny')
  await click('Save merge')
  await click('Prepare copies')
  assert.equal((await csv('Clean copy (2)'))[0]['Full Name'], 'Jenny')
  const [changed] = await csv('Download changes (1)')
  assert.equal(changed['After · Full Name'], 'Jenny')
  assert.equal(changed['Before · Full Name'], 'Jane')
  await click('Undo')
  await click('Exclude row · 1. new.csv #1')
  assert.equal((await csv('Detailed groups (2)')).length, 2)
  await click('Restore excluded rows (1)')
  await scope.getByRole('searchbox', { name: 'Search groups' }).fill('Seoul')
  await click('Search groups')
  assert.match(await group.innerText(), /Food/)
  assert.equal((await csv('Detailed groups (5)')).length, 5)
  console.log('PASS manual merge, change history, undo, exclusion and search')
  await open('en', [
    ['a.csv', 'Name\nFilip\nDave'],
    ['b.csv', 'Name\nPhilippe'],
  ])
  await select('Matching · Name', 'Double Metaphone')
  await click('Find overlaps')
  await group.locator('summary').click()
  assert.match(await group.innerText(), /a.csv #1 ↔ 2. b.csv #1 · 80%/)
  assert.equal((await csv('Needs review (1)'))[0]['Best match (%)'], '80.00')
  await select('Processing', 'Remove matches from')
  assert.ok(await btn('Prepare copies').isDisabled())
  await click('Confirm match')
  await click('Prepare copies')
  assert.equal((await csv('Clean copy (1)'))[0].Name, 'Dave')
  console.log('PASS uncertain matches require confirmation before removal')
  const book = utils.book_new()
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['ID', 'Data'],
      ['009', 'wrong'],
    ]),
    'Old',
  )
  utils.book_append_sheet(
    book,
    utils.aoa_to_sheet([
      ['Customer', 'Name'],
      ['001', 'Nora'],
    ]),
    'Current',
  )
  await open('en', [
    ['ids.csv', 'ID,Note\n001,first\n002,next'],
    ['crm.xlsx', write(book, { type: 'buffer', bookType: 'xlsx' })],
  ])
  await click('Find overlaps')
  assert.equal((await csv('Unmatched records (2)')).length, 2)
  await select('Sheet', 'Current')
  assert.equal(await btn('Unmatched records (2)').count(), 0)
  assert.ok(await btn('Find overlaps').isDisabled())
  await select('File 2 · ID', 'Customer')
  await click('Find overlaps')
  assert.equal((await csv('Matched records (1)'))[0].ID, '001')
  await click('Stack rows')
  await click('Import')
  await scope.locator('.stGridView').waitFor()
  assert.equal((await csv('Download')).length, 3)
  console.log('PASS CSV + XLSX, sheet reset, leading zeros and original stacked import')
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await inspect()
    await click(tr('Merge here') + ' · 2. contacts.csv #2')
    await click('Cancel')
    await select('Processing', 'Remove matches from')
    await click('Prepare copies')
    assert.equal((await csv(tr('Match crosswalk') + ' (2)')).length, 2)
    if (lang === 'de') await shot('cross-mobile')
  }
  assert.deepEqual(errors, [])
  console.log('PASS five locales at 320px without uploads or third-party requests')
} catch (e) {
  console.log(errors, (await scope.allInnerTexts()).join('').slice(-1700))
  await shot('cross-error')
  throw e
} finally {
  await browser.close()
}
