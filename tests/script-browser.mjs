import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import Papa from 'papaparse'

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
const context = await browser.newContext({ viewport: { width: 1250, height: 850 } })
const page = await context.newPage()
page.setDefaultTimeout(14000)
const previewUrl = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const headers = (await readFile(new URL('../public/_headers', import.meta.url), 'utf8'))
  .split('\n')
  .filter((s) => s.trim().startsWith('Content-Security-Policy: '))
  .map((s) => s.trim().slice(25))
let runtime = 0
import { createServer } from 'node:http'
// Chromium can load nested workers outside page routing. Serve the policy
// directly so the script worker really has the asset-specific restrictions.
const server = createServer(async (req, res) => {
  const response = await fetch(previewUrl + req.url)
  const script = req.url.startsWith('/assets/script.worker-')
  if (script) runtime++
  res.writeHead(response.status, {
    'Content-Type': response.headers.get('content-type') || 'application/octet-stream',
    'Content-Security-Policy': script ? headers.at(-1) : headers[0],
  })
  res.end(Buffer.from(await response.arrayBuffer()))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = 'http://127.0.0.1:' + server.address().port
await page.context().route('**/*', async (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (request.method() === 'GET' && url.origin === new URL(base).origin) {
    return route.continue()
  }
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

const fixture = 'ID,Name\n01,Amy\n02,Bob\n03,Dan\n04,Jo\n05,Moe\n06,Sam'
const panel = scope.locator('.stScript')
const editor = panel.locator('textarea')
const code =
  'async function runOnItem(item){\n  scriptCache.n=(scriptCache.n||0)+1\n  console.log(item.Name,scriptCache.n)\n  return {Name: await Promise.resolve(item.Name+"-"+scriptCache.n)}\n}'
const partial =
  'function runOnItem(item){if(item.ID==="06") throw Error("bad row");return {Name:"wrong"}}'
const preview = () => click(tr('Preview changes') + ' · 5')
const run = () => btn(tr('Run script') + ' · 6')
const row = (n) => grid.getByRole('checkbox', { name: String(n), exact: true })
const report = panel.locator('.stScriptResult')
const names = async () => (await csv('Download')).map((r) => r.Name)
const original = ['Amy', 'Bob', 'Dan', 'Jo', 'Moe', 'Sam']
try {
  await open()
  assert.equal(runtime, 0)
  await select('Action', 'Run JavaScript')
  await editor.fill(code)
  assert(await run().isDisabled())
  await preview()
  assert.match(await report.innerText(), /Amy-1/)
  assert.match(await report.locator('pre').innerText(), /Moe 5/)
  assert.equal(runtime, 1)
  assert.deepEqual(await names(), original)
  await panel.locator('summary').click()
  await panel.getByLabel('Script name').fill('Append index')
  await click('Save script')
  await row(3).check()
  assert(await btn('Run script · 1').isDisabled())
  await row(1).check()
  await click('Preview changes · 2')
  await click('Run script · 2')
  assert.match(await report.innerText(), /Edited 2/)
  assert.deepEqual(await names(), ['Amy-1', 'Bob', 'Dan-2', 'Jo', 'Moe', 'Sam'])
  await click('Undo')
  assert.deepEqual(await names(), original)
  await click('Redo')
  assert.equal((await names())[2], 'Dan-2')
  await click('Undo')
  await editor.fill(partial)
  await preview()
  await run().click()
  await panel.getByRole('alert').waitFor()
  assert.match(await panel.getByRole('alert').innerText(), /Record 6. bad row/)
  await editor.fill('function runOnItem(){while(true){}}')
  assert.deepEqual(await names(), original)
  await btn('Preview changes · 5').click()
  await scope.locator('.scriptWait button').click()
  await panel.getByRole('alert').waitFor()
  assert.match(await panel.getByRole('alert').innerText(), /canceled/)
  await editor.fill(code)
  assert.deepEqual(await names(), original)
  await open()
  await select('Action', 'Run JavaScript')
  await panel.locator('summary').click()
  await click('Append index')
  assert.equal(await editor.inputValue(), code)
  assert(await run().isDisabled())
  await preview()
  await scope.getByRole('searchbox', { name: 'Search', exact: true }).fill('Sam')
  await page.keyboard.press('Enter')
  await btn('Run script · 1').waitFor()
  assert(await btn('Run script · 1').isDisabled())
  await click('Preview changes · 1')
  await click('Run script · 1')
  assert.deepEqual(await names(), [...original.slice(0, 5), 'Sam-1'])
  page.once('dialog', (d) => d.accept())
  await panel.getByRole('button', { name: 'Delete', exact: true }).click()
  assert.equal(await btn('Append index').count(), 0)
  for (const lang of ['de', 'fr', 'es', 'ja']) {
    await page.setViewportSize({ width: 320, height: 800 })
    await open(lang)
    await select('Action', 'Run JavaScript')
    await editor.fill(code)
    await preview()
    if (process.env.YM_SHOTS)
      await panel.screenshot({ path: process.env.YM_SHOTS + '/script-' + lang + '.png' })
    await run().click()
    await idle()
    assert.equal((await names())[5], 'Sam-6')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Script isolation, preview, selection, download, undo, rollback, cancellation, search, local library and mobile locales passed.',
  )
} catch (e) {
  console.log(await panel.allInnerTexts(), errors)
  throw e
} finally {
  await browser.close()
  server.close()
}
