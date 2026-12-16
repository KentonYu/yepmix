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
const group = scope.locator('.stGroup')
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
const fixture = 'Key,Name,Note\nA,Alpha,first\nB,Beta,\nA,Alphaville,\nB,,two\nC,Gamma,ok'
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
  await chooser.setFiles({ name: 'local.csv', mimeType: 'text/csv', buffer: Buffer.from(source) })
  await scope.locator('.stGridView').waitFor()
  await select('Action', 'Duplicates')
}
async function file(label) {
  const [download] = await Promise.all([page.waitForEvent('download'), btn(label).click()])
  assert.equal(await download.failure(), null)
  return readFile(await download.path())
}
const csv = async (k) => Papa.parse((await file(k)).toString(), { header: true }).data
async function shot(name) {
  if (process.env.YM_SHOTS)
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}
try {
  await open()
  await click('Find duplicates')
  await group.waitFor()
  assert.equal(await group.locator('.stTag').innerText(), 'Needs review')
  assert.equal((await csv('Download')).length, 5)
  assert.deepEqual(
    (await csv('Download groups')).map((r) => r.Row),
    ['1', '3', '2', '4'],
  )
  await shot('dup-desktop')
  await click('Name #3')
  await click('Destination #3')
  assert.equal(await group.locator('.stTag').innerText(), 'Ready')
  await click('Next group')
  await click('Skip group')
  assert.equal(await group.locator('.stTag').innerText(), 'Skipped')
  await click('Apply ready groups (1)')
  assert.ok(await btn('Save steps').isDisabled())
  const changed = await csv('Download')
  assert.deepEqual(
    changed.map((r) => r.Name),
    ['Beta', 'Alphaville', '', 'Gamma'],
  )
  assert.equal(changed[1].Note, 'first')
  const log = await csv('Download changes (2)')
  assert.equal(log[0].Change, 'Removed')
  assert.equal(log[1]['After · Note'], 'first')
  await click('Undo')
  assert.equal((await csv('Download')).length, 5)
  await click('Redo')
  assert.deepEqual(await csv('Download'), changed)
  console.log('PASS read-only review, field choice, destination, skip, change log and undo/redo')
  await open()
  await click('Find duplicates')
  await select('Conflict rule · Name', 'Longest')
  await scope.getByRole('searchbox', { name: 'Search groups' }).fill('Beta')
  await click('Search groups')
  assert.match(await group.innerText(), /Beta/)
  await click('Apply ready groups (2)')
  const merged = await csv('Download')
  assert.deepEqual(
    merged.map((r) => r.Name),
    ['Alphaville', 'Beta', 'Gamma'],
  )
  const steps = await file('Save steps')
  await click('Undo')
  await scope
    .locator('input[type=file]')
    .setInputFiles({ name: 'rules.json', mimeType: 'application/json', buffer: steps })
  await scope.locator('.stMergeLog').waitFor()
  assert.deepEqual(await csv('Download'), merged)
  console.log('PASS column rule, search does not limit batch, steps replay')
  await open('en', 'Key,X\nJames,1\nJams,1\nJoe,3')
  await select('Matching', 'Jaro-Winkler')
  await page.getByLabel('Automatic from (%)', { exact: true }).fill('100')
  await select('Processing', 'Remove duplicates')
  await click('Find duplicates')
  await group.locator('summary').click()
  assert.match(await group.innerText(), /#1 ↔ #2/)
  assert.ok(await btn('Apply ready groups (0)').isDisabled())
  await click('Confirm match')
  assert.ok(await btn('Apply ready groups (1)').isEnabled())
  await click('Exclude row #2')
  assert.equal(await group.count(), 0)
  await click('Restore excluded rows (1)')
  await click('Find duplicates')
  assert.ok(await btn('Apply ready groups (0)').isDisabled())
  console.log('PASS fuzzy explanation, confirmation gate, exclusion and restore')
  const people =
    'Contact,Site,Person\nj.d+work@googlemail.com;team@example.com,https://eu.example.co.uk/a?q=1,Filip\njd@gmail.com,app.example.co.uk/b,Philippe\njd@other.com,app.example.co.uk/b,Filip'
  const toggle = async (label) => {
    await scope.getByRole('checkbox', { name: tr(label), exact: true }).click()
    await idle()
  }
  await open('en', 'Key,Label\nA,Alpha\nA,Alphi')
  await select('Matching', 'Per column')
  await toggle('Label')
  await select('Matching · Label', 'Levenshtein')
  const minimum = scope.getByLabel('Column minimum (%) · Label', { exact: true })
  assert.equal(await minimum.inputValue(), '90')
  await click('Find duplicates')
  assert.equal(await group.count(), 0)
  await minimum.fill('80')
  await click('Find duplicates')
  await group.waitFor()
  await group.locator('summary').click()
  assert.match(await group.innerText(), /Label · Levenshtein · ≥ 80%/)
  await minimum.fill('81')
  assert.equal(await group.count(), 0)
  await click('Find duplicates')
  assert.equal(await group.count(), 0)
  await select('Matching · Label', 'Exact')
  assert.equal(await minimum.count(), 0)
  console.log('PASS column minimum cannot be masked by a strong match on another key')
  await open('en', people)
  await select('Matching', 'Per column')
  await select('Matching · Contact', 'Email')
  await toggle('Multiple values (;)')
  await toggle('Site')
  await select('Matching · Site', 'URL')
  await toggle('Ignore subdomains')
  await toggle('Ignore path')
  await select('Processing', 'Remove duplicates')
  await click('Find duplicates')
  assert.equal(await group.count(), 0)
  await toggle('Ignore query')
  await click('Find duplicates')
  await group.waitFor()
  await group.locator('summary').click()
  assert.match(await group.innerText(), /Contact · Email · Multiple values/)
  assert.match(await group.innerText(), /Site · URL · Ignore subdomains/)
  assert.deepEqual(
    (await csv('Download groups')).map((r) => r.Row),
    ['1', '2'],
  )
  await shot('rule-desktop')
  await click('Apply ready groups (1)')
  const contacts = await csv('Download')
  assert.equal(contacts.length, 2)
  assert.equal(contacts[0].Contact, 'j.d+work@googlemail.com;team@example.com')
  const contactSteps = await file('Save steps')
  await click('Undo')
  await scope
    .locator('input[type=file]')
    .setInputFiles({ name: 'rules.json', mimeType: 'application/json', buffer: contactSteps })
  await scope.locator('.stMergeLog').waitFor()
  assert.deepEqual(await csv('Download'), contacts)
  await open('en', people)
  await select('Matching', 'Per column')
  await select('Matching · Contact', 'Email')
  await toggle('Multiple values (;)')
  await toggle('Person')
  await select('Matching · Person', 'Double Metaphone')
  await select('Processing', 'Remove duplicates')
  await click('Find duplicates')
  await group.locator('summary').click()
  assert.match(await group.innerText(), /Contact 100% · Person 80%/)
  assert.ok(await btn('Apply ready groups (0)').isDisabled())
  await click('Confirm match')
  await click('Apply ready groups (1)')
  assert.deepEqual(await csv('Download'), contacts)
  console.log('PASS rule changes, mixed email lists and URL keys, replay and phonetic review')
  await page.setViewportSize({ width: 320, height: 750 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await select('Matching', 'Per column')
    await select(tr('Matching') + ' · Key', 'URL')
    await toggle('Ignore query')
    await select(tr('Matching') + ' · Key', 'Smart text')
    await click('Find duplicates')
    await group.waitFor()
    await select(tr('Conflict rule') + ' · Name', 'Longest')
    assert.equal(await group.locator('.stTag').innerText(), tr('Ready'))
    await click(tr('Apply ready groups') + ' (2)')
    assert.deepEqual(await csv('Download'), merged)
  }
  assert.deepEqual(errors, [])
  console.log('PASS five languages at 320px, no uploads')
} catch (e) {
  console.log(errors, (await scope.allInnerTexts()).join('').slice(-1300))
  throw e
} finally {
  await browser.close()
}
