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
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}

const fixture =
  'ID,Country,Role,Name,Rate\nL1,France,Founder,José,2\nL2,Germany,CEO,Jose,4\nL3,France,Analyst,Josef,8\nL4,USA,Founder,Sam,0'
const field = (name, i = 0) => scope.getByLabel(tr(name), { exact: true }).nth(i)
const choose = async (label, i, value) => {
  await scope
    .getByRole('combobox', { name: tr(label), exact: true })
    .nth(i)
    .click()
  await page
    .getByRole('option', { name: label === 'Column' ? value : tr(value), exact: true })
    .click()
  await idle()
}
const rows = () => grid.locator('tbody tr').count()
const download = () => csv('Download')
const preview = async () => {
  await click('Preview changes')
  await scope.locator('.stStats[role=status]').waitFor()
}
try {
  await open()
  await select('Action', 'Filter')
  await select('Column', 'Country')
  await select('Condition', 'Equals')
  await field('Value').fill('France')
  await click('Add condition')
  await select('Group 1', 'Any (OR)')
  await choose('Condition', 1, 'Equals')
  await field('Value', 1).fill('Germany')
  await click('Add group')
  await choose('Column', 2, 'Role')
  await choose('Condition', 2, 'In list')
  await field('Value', 2).fill('CEO, Founder')
  await click('Show matches')
  assert.equal(await rows(), 2)
  assert.deepEqual(
    (await csv('Export matches')).map((r) => r.ID),
    ['L1', 'L2'],
  )
  await click('Sort · Role')
  assert.deepEqual(
    (await csv('Export matches')).map((r) => r.ID),
    ['L2', 'L1'],
  )
  const keepOrder = scope.getByRole('checkbox', { name: 'Keep current sort order' })
  assert(await keepOrder.isChecked())
  assert.deepEqual(
    (await download()).map((r) => r.ID),
    ['L3', 'L2', 'L1', 'L4'],
  )
  await keepOrder.uncheck()
  assert.deepEqual(
    (await download()).map((r) => r.ID),
    ['L1', 'L2', 'L3', 'L4'],
  )
  await keepOrder.check()
  await click('Sort · Role')
  assert.equal(await grid.locator('th[aria-sort=descending]').count(), 1)
  assert.deepEqual(
    (await csv('Export matches')).map((r) => r.ID),
    ['L1', 'L2'],
  )
  await click('Sort · Role')
  assert.equal(await grid.locator('th[aria-sort]').count(), 0)
  assert.equal((await download()).length, 4)
  await scope.locator('summary').filter({ hasText: 'Saved filters' }).click()
  await field('Filter name').fill('Founders')
  await click('Save filter')
  const filter = await file('Download filter')
  assert.equal(JSON.parse(filter.toString()).name, 'Founders')
  await field('Filter name').fill('Leaders')
  await click('Update filter')
  await click('New filter')
  await select('Saved filters', 'Leaders')
  await click('Clear view')
  assert.equal(await rows(), 4)
  await click('Show matches')
  await shot('edit-filter')
  await select('Action', 'Bulk edit')
  await select('Column', 'Name')
  await field('Value').fill('{{Role}} · {{Name}}')
  await preview()
  assert.match(await scope.locator('.stBulkPreview').innerText(), /CEO · Jose/)
  assert.equal((await download())[0].Name, 'José')
  await field('Value').fill('Hi {{Name}}')
  assert.equal(await btn('Apply (2)').count(), 0)
  await preview()
  await click('Apply (2)')
  const changed = await download()
  assert.deepEqual(
    changed.map((r) => r.Name),
    ['Hi José', 'Hi Jose', 'Josef', 'Sam'],
  )
  const steps = await file('Save steps')
  await click('Undo')
  assert.equal((await download())[0].Name, 'José')
  await scope
    .locator('input[type=file]')
    .setInputFiles({ name: 'recipe.json', mimeType: 'application/json', buffer: steps })
  await scope.getByRole('button', { name: 'Undo', exact: true }).waitFor()
  await idle()
  assert.deepEqual(await download(), changed)
  const tooMany = JSON.parse(steps.toString())
  tooMany.steps = Array(101).fill(tooMany.steps[0])
  await scope
    .locator('input[type=file]')
    .setInputFiles({
      name: 'tooMany.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(tooMany)),
    })
  await scope.locator('[role=alert]').waitFor()
  assert.equal(await scope.locator('[role=alert]').innerText(), '100 steps')
  assert.deepEqual(await download(), changed)
  await select('Action', 'Filter')
  await scope.locator('summary').filter({ hasText: 'Saved filters' }).click()
  const [load] = await Promise.all([page.waitForEvent('filechooser'), btn('Load filter').click()])
  await load.setFiles({ name: 'rules.json', mimeType: 'application/json', buffer: filter })
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('input')).some((e) => e.value === 'Founders'),
  )
  await click('Show matches')
  assert.equal(await rows(), 2)
  console.log(
    'PASS view, grouped filters, filtered download, rename and reload, template, undo and replay',
  )
  await open()
  await select('Action', 'Find and replace')
  await scope.getByRole('checkbox', { name: 'All columns' }).check()
  await field('Find').fill('jose')
  await field('Replace with').fill('Jo')
  await field('Ignore accents').check()
  await field('Whole words').check()
  await preview()
  await shot('edit-replace')
  await click('Replace all (2)')
  assert.deepEqual(
    (await download()).map((r) => r.Name),
    ['Jo', 'Jo', 'Josef', 'Sam'],
  )
  await click('Undo')
  await field('Regular expression').check()
  await field('Find').fill('^(?<code>L)(\\d+)$')
  await field('Replace with').fill('$<code>-$2')
  await preview()
  await click('Replace all (4)')
  assert.deepEqual(
    (await download()).map((r) => r.ID),
    ['L-1', 'L-2', 'L-3', 'L-4'],
  )
  await click('Undo')
  await select('Action', 'Filter')
  await select('Condition', 'Regular expression')
  await field('Value').fill('^L[24]$')
  await click('Show matches')
  assert.equal(await rows(), 2)
  await grid.getByRole('checkbox', { name: '2', exact: true }).check()
  await click('Bulk edit (1)')
  await select('Column', 'Rate')
  await select('Operation', 'Math operation')
  await select('Operator', 'Divide')
  await field('Value').fill('10')
  await field('Divide by cell value').check()
  await preview()
  await click('Apply (1)')
  assert.deepEqual(
    (await download()).map((r) => r.Rate),
    ['2', '2.50', '8', '0'],
  )
  assert.ok(await btn('Save steps').isDisabled())
  console.log(
    'PASS accent and word boundaries, isolated regex, direct selection over filtered view and exact division',
  )
  await open('en', 'N,State\n' + Array.from({ length: 55 }, (_, i) => i + ',raw').join('\n'))
  await grid.getByRole('checkbox', { name: '24', exact: true }).check()
  await click('→')
  await grid.getByRole('checkbox', { name: '27', exact: true }).click({ modifiers: ['Shift'] })
  await click('Bulk edit (4)')
  await select('Column', 'State')
  await field('Value').fill('done')
  await preview()
  await click('Apply (4)')
  assert.deepEqual(
    (await download()).filter((r) => r.State === 'done').map((r) => r.N),
    ['23', '24', '25', '26'],
  )
  await field('Search').fill('done')
  await field('Search').press('Enter')
  await btn('Export matches').waitFor()
  await click('Select all matches')
  await btn('Clear selection').waitFor()
  await click('Clear selection')
  await select('Operation', 'Add prefix')
  await field('Value').fill('!')
  await preview()
  await click('Apply (4)')
  assert.equal((await download()).filter((r) => r.State === '!done').length, 4)
  console.log('PASS across pages, shift range, select all, clear and full-text scope')
  await open('en', 'Key,Name\n1,' + 'a'.repeat(50) + '!')
  await select('Action', 'Find and replace')
  await field('Regular expression').check()
  await field('Find').fill('(')
  await clickPatternError(/regular expression/)
  await scope.getByRole('checkbox', { name: 'All columns' }).check()
  await field('Find').fill('^(a+)+$')
  await clickPatternError(/too long/)
  assert.equal((await download())[0].Name, 'a'.repeat(50) + '!')
  console.log('PASS invalid and over-time patterns preserve current table')
  async function clickPatternError(pattern) {
    await btn('Preview changes').click()
    await scope.locator('[role=alert]').waitFor()
    assert.match(await scope.locator('[role=alert]').innerText(), pattern)
  }
  await page.setViewportSize({ width: 320, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await select('Action', 'Filter')
    await select('Column', 'Country')
    await field('Value').fill('france')
    await click('Show matches')
    await select('Action', 'Bulk edit')
    await select('Column', 'Role')
    await select('Operation', 'Add suffix')
    await field('Value').fill('!')
    await preview()
    await click(tr('Apply') + ' (2)')
    assert.equal((await download())[2].Role, 'Analyst!')
  }
  assert.deepEqual(errors, [])
  console.log('PASS five languages at 320px, same-origin GET only')
} catch (e) {
  console.log(errors, (await scope.allInnerTexts()).join('').slice(-1500))
  await shot('edit-error')
  throw e
} finally {
  await browser.close()
}
