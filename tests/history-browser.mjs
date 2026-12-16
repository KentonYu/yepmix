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
const field = (k) => scope.getByRole('textbox', { name: tr(k), exact: true })
const grid = scope.locator('.stGridView')
const cell = (col, i) => grid.getByRole('button', { name: col + ' ' + i, exact: true })

const changes = scope.locator('.stChanges')
const items = changes.locator('.stChange')
const entry = (i) => items.nth(i).getByRole('button')
async function edit(name, v, i = 1) {
  await cell(name, i).click()
  await field('Edit cell').fill(v)
  await field('Edit cell').press('Enter')
  await idle()
}
async function reverse(i) {
  await entry(i).click()
  await idle()
}
const result = async () => (await csv('Download'))[0]
async function shot(name) {
  if (process.env.YM_SHOTS)
    await changes.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png' })
}
try {
  await open()
  await edit('Contact', 'phone')
  await edit('Team', 'Paris')
  await changes.locator('summary').click()
  assert.equal(await items.count(), 2)
  assert.match(await items.nth(1).innerText(), /Contact.*Row 1/)
  assert.equal(await items.locator('time').count(), 2)
  await reverse(1)
  assert.equal((await result()).Contact, 'one@example.org')
  assert.equal((await result()).Team, 'Paris')
  assert.match(await entry(1).innerText(), /Redo/)
  await reverse(1)
  assert.equal((await result()).Contact, 'phone')
  await edit('Contact', 'new')
  assert(await entry(2).isDisabled())
  assert.match(await items.nth(2).innerText(), /dependent/)
  await shot('history-desktop')
  await reverse(1)
  assert.equal((await result()).Team, 'East')
  await edit('Team', 'Berlin')
  assert(await btn('Redo').isDisabled())
  assert.equal(await items.count(), 3)
  assert.equal((await result()).Contact, 'new')
  console.log('PASS selected undo and redo, later dependent edits, new branch and CSV')
  for (let i = 0; i < 9; i++) await edit('Cost', String(i))
  assert.equal(await items.count(), 10)
  await click('Show all changes')
  assert.equal(await items.count(), 12)
  await click('Show latest 10')
  await cell('Team', 1).press('Control+z')
  await idle()
  assert.equal((await result()).Cost, '7')
  await cell('Team', 1).press('Control+Shift+z')
  await idle()
  assert.equal((await result()).Cost, '8')
  await click('Start over')
  assert.equal(await changes.count(), 0)
  console.log('PASS ten recent changes, complete session list, shortcuts and clearing on reset')
  await page.setViewportSize({ width: 320, height: 800 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await edit('Team', 'Osaka')
    await edit('Team', 'Tokyo')
    await edit('Cost', '99')
    await changes.locator('summary').click()
    assert(await entry(2).isDisabled())
    if (lang === 'de') await shot('history-de')
    await reverse(1)
    assert.equal((await result()).Team, 'Osaka')
    assert.equal((await result()).Cost, '99')
    await reverse(1)
    assert.equal((await result()).Team, 'Tokyo')
  }
  assert.deepEqual(errors, [])
  console.log('PASS real edits and downloads in five languages at 320px, no uploads')
} finally {
  await browser.close()
}
