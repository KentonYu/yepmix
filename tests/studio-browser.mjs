import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const page = await browser.newPage({ viewport: { width: 360, height: 810 } })
page.setDefaultTimeout(7000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 240))
})
const requests = []
let entitled = false
await page.route('**/api/payments/*', (route) => {
  const req = route.request()
  const data = req.postDataJSON()
  assert.ok(!req.url().endsWith('/start'))
  requests.push(data)
  if (entitled && data.tool === 'editor')
    return route.fulfill({ json: { state: 'paid', plan: 'month', expires: Date.now() + 86400000 } })
  return route.fulfill({ json: { state: 'new', plan: data.plan } })
})
const button = (name) => page.getByRole('button', { name, exact: true })
const click = (name) => button(name).click()
async function choose(name, option) {
  await page.getByRole('combobox', { name, exact: true }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}
async function visit(slug, sample = true) {
  await page.goto((process.env.YEPMIX_URL || 'http://127.0.0.1:4173') + '/' + slug)
  if (slug.startsWith('split-')) await click('Advanced')
  if (sample) await click('Try a sample')
}
async function ready() {
  await page.locator('.stGridView').waitFor()
  await page.locator('.studio fieldset:not([disabled])').waitFor()
  assert.equal(await page.locator('.studio [role=alert]').count(), 0)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
}
async function download(name = 'Download') {
  const [file] = await Promise.all([page.waitForEvent('download'), click(name)])
  return readFile(await file.path())
}
try {
  await visit('csv-editor')
  await ready()
  await choose('Action', 'Filter')
  await choose('Column', 'City')
  await page.getByLabel('Value', { exact: true }).fill('Boston')
  await click('Apply')
  await ready()
  assert.equal(await page.locator('tbody tr').count(), 3)
  const steps = await download('Save steps')
  await click('Undo')
  await ready()
  assert.equal(await page.locator('tbody tr').count(), 5)
  await page
    .locator('.studio input[type=file]')
    .setInputFiles({ name: 'steps.json', mimeType: 'application/json', buffer: steps })
  await ready()
  assert.equal(await page.locator('tbody tr').count(), 3)
  await click('Company 1')
  await page.getByLabel('Edit cell', { exact: true }).fill('Edited')
  await page.locator('.stCell .btn').click()
  assert.match((await download()).toString(), /001,Edited,/)
  assert.equal(requests.length, 1, 'replacing sample data with a manual edit begins a batch')
  assert.equal(requests[0].tool, 'editor')
  requests.length = 0
  console.log('PASS editor, filter, undo, recipe, edit and download')
  await visit('csv-editor', false)
  await page.locator('.studio input[type=file]').setInputFiles({
    name: 'items.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Code,Name\n001,AA;; BB|CC|DD\n002,QQ'),
  })
  await ready()
  await choose('Action', 'Split into columns')
  await choose('Column', 'Name')
  const field = (name) => page.getByLabel(name, { exact: true })
  await field('Separator').fill('|')
  for (const label of ['Semicolon', 'Space', 'Merge consecutive separators'])
    await field(label).check()
  await field('Column count').fill('3')
  await page.locator('.studio .stToggle').filter({ hasText: /^2$/ }).locator('input').uncheck()
  assert.match(await page.locator('.stPreview').innerText(), /3 · CC\|DD/)
  await click('Apply')
  await ready()
  const splitCSV = (await download()).toString()
  assert.match(splitCSV, /Code,Name,Name 1,Name 3/)
  assert.match(splitCSV, /001,AA;; BB\|CC\|DD,AA,CC\|DD/)
  assert.match(splitCSV, /002,QQ,QQ,$/)
  await choose('Action', 'Extract text')
  await click('MID(value, 2, 3)')
  await field('Expression').fill('MID(value, 6, 2)')
  assert.match(await page.locator('.stPreview').innerText(), /1 · BB/)
  await click('Apply')
  await ready()
  const extracted = await download()
  assert.match(extracted.toString(), /AA,CC\|DD,BB/)
  const recipe = await download('Save steps')
  await click('Undo')
  await ready()
  await click('Undo')
  await ready()
  await page
    .locator('.studio input[type=file]')
    .setInputFiles({ name: 'split.json', mimeType: 'application/json', buffer: recipe })
  await ready()
  assert.deepEqual(await download(), extracted)
  assert.equal(requests.length, 1, 'edits and recipe replay reuse the unlocked input')
  assert.ok(requests.every((r) => r.tool === 'editor'))
  requests.length = 0
  console.log('PASS multi-delimiter preview, keep selected parts, MID, export and recipe replay')
  await visit('csv-diff')
  await click('Compare')
  await ready()
  assert.match((await download()).toString(), /Changed,001,Total,42,44/)
  await visit('json-to-csv')
  await ready()
  assert.match((await download()).toString(), /user.name,user.city/)
  await choose('Format', 'Parquet')
  const parquet = await download()
  assert.equal(parquet.subarray(0, 4).toString(), 'PAR1')
  assert.equal(requests.length, 0)
  entitled = true
  await visit('csv-editor', false)
  await page
    .locator('.studio input[type=file]')
    .setInputFiles({ name: 'data.parquet', mimeType: 'application/octet-stream', buffer: parquet })
  await ready()
  assert.match((await download()).toString(), /001,Mina,London/)
  assert.equal(requests.length, 2, 'pass is verified on open and again on download')
  assert.equal(requests[0].batch, requests[1].batch)
  assert.ok(requests.every((r) => r.tool === 'editor'))
  requests.length = 0
  entitled = false
  await visit('company-name-cleaner')
  await ready()
  await click('Apply')
  assert.match((await download()).toString(), /42,Acme\r/)
  await visit('phone-number-extractor')
  await ready()
  await click('Apply')
  assert.match((await download()).toString(), /12025550143/)
  await visit('csv-to-sqlite')
  await ready()
  assert.equal((await download()).subarray(0, 15).toString(), 'SQLite format 3')
  console.log('PASS CSV diff, nested JSON, company, phone and SQLite')
  await visit('split-csv-by-column')
  await ready()
  await choose('Split by', 'File count')
  await click('Preview files')
  const files = unzipSync(await download('Download ZIP'))
  assert.equal(Object.keys(files).length, 2)
  assert.match(strFromU8(files['002.csv']), /004,Luna/)
  await visit('split-excel-by-column')
  await ready()
  await choose('Format', 'Excel')
  await click('Preview files')
  assert.ok(unzipSync(await download('Download ZIP'))['001.xlsx'])
  await choose('Split by', 'No split')
  await choose('Format', 'JSONL')
  const lines = (await download()).toString().split('\n')
  assert.equal(lines.length, 5)
  assert.equal(JSON.parse(lines[0]).ID, '001')
  assert.equal(requests.filter((r) => r.tool).length, 0)
  await visit('split-csv-by-column', false)
  await page.locator('.studio input[type=file]').setInputFiles({
    name: 'private.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('id,company\n1,private-a\n2,private-b\n3,private-c\n4,private-d'),
  })
  await ready()
  await page.getByLabel('Rows per file', { exact: true }).fill('1')
  await click('Preview files')
  assert.equal(Object.keys(unzipSync(await download('Download ZIP'))).length, 4)
  assert.ok(!JSON.stringify(requests).includes('private'))
  assert.equal(requests.at(-1).tool, 'csv')
  await page.getByLabel('Rows per file', { exact: true }).fill('2')
  await click('Preview files')
  const previous = requests.at(-1).batch
  assert.equal(Object.keys(unzipSync(await download('Download ZIP'))).length, 2)
  assert.equal(requests.length, 1)
  await visit('split-csv-by-column', false)
  await page.locator('.studio input[type=file]').setInputFiles({
    name: 'private.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('id,company\n1,private-4'),
  })
  await page.locator('.resultLock button').waitFor()
  assert.equal(await page.locator('.stGridView').count(), 0)
  assert.ok(!(await page.locator('.studio').innerText()).includes('private-4'))
  assert.notEqual(requests.at(-1).batch, previous)
  const locked = requests.at(-1).batch
  await page.locator('.resultLock button').click()
  await button('Pay $1.00').waitFor()
  assert.equal(requests.at(-1).batch, locked)
  assert.ok(!JSON.stringify(requests).includes('private'))
  await click('Back to preview')
  await page.setViewportSize({ width: 320, height: 700 })
  for (const lang of ['en', 'de', 'es', 'fr', 'ja', 'zh']) {
    const labels =
      lang === 'en'
        ? {}
        : JSON.parse(
            await readFile(new URL('../src/locales/' + lang + '.json', import.meta.url), 'utf8'),
          ).messages
    const label = (k) => labels[k] ?? k
    await visit((lang === 'en' ? '' : lang + '/') + 'csv-editor', false)
    await click(label('Try a sample'))
    await ready()
    await choose(label('Action'), label('Split into columns'))
    await choose(label('Column'), 'Company')
    await field(label('Space')).check()
    await field(label('Merge consecutive separators')).check()
    await field(label('Column count')).fill('2')
    assert.match(await page.locator('.stPreview').innerText(), /2 · Inc[.]/)
    await ready()
    await click(label('Apply'))
    await ready()
    await choose(label('Action'), label('Extract text'))
    await click('LEFT(value, 3)')
    await ready()
    assert.match(await page.locator('.stPreview').innerText(), /1 · Acm/)
    await click(label('Apply'))
    await ready()
    assert.match((await download(label('Download'))).toString(), /Acme,Inc[.],Acm/)
  }
  console.log('PASS split and extract across six locales at 320px')
  assert.deepEqual(errors, [])
  console.log('PASS split ZIP, Excel, allowances and local-only checkout payload')
} catch (e) {
  console.log(errors, await page.locator('.studio [role=alert]').allInnerTexts())
  throw e
} finally {
  await browser.close()
}
