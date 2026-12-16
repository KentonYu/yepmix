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

const dialog = scope.getByRole('dialog')
const cell = (col, i) => grid.getByRole('button', { name: col + ' ' + i, exact: true })
const input = (name) => dialog.getByRole('textbox', { name, exact: true })
const row = (i) => grid.getByRole('checkbox', { name: String(i), exact: true })
const closeWait = async () => {
  await dialog.waitFor({ state: 'hidden' })
  await idle()
}
const paste = async (cell, text) => {
  await page.evaluate((v) => navigator.clipboard.writeText(v), text)
  await cell.focus()
  await page.keyboard.press('Control+v')
}
try {
  await page
    .context()
    .grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin })
  await open()
  await click('Manage columns')
  await toggle('Require unique values')
  await action('Hide column', 'Secret')
  await pick('Live')
  await click('Use suggestion')
  await saveColumns()

  const count = () => grid.locator('[data-in-range]').count()
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  const shot = async (name) => {
    if (process.env.YM_SHOTS)
      await grid.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png' })
  }
  await click('Sort · ID')
  await click('Sort · ID')
  await row(1).check()
  await cell('Day', 3).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  assert.equal(await count(), 4)
  await page.keyboard.press('Control+c')
  assert.equal((await clipboard()).replace(/\r/g, ''), '2024-02-29\tWest\n2024-01-03\tEast')
  assert(await row(1).isChecked())
  await shot('cells-range')
  await paste(cell('Team', 2), 'A\tB\nC\tD')
  await idle()
  let out = await csv('Download')
  assert.deepEqual(
    out.map((r) => [r.Day, r.Secret, r.Team]),
    [
      ['2024-01-02', 'Private-A', 'East'],
      ['C', 'Private-B', 'D'],
      ['A', 'Private-C', 'B'],
    ],
  )
  assert(await btn('Save steps').isDisabled())
  await click('Undo')
  assert.equal((await csv('Download'))[1].Team, 'East')
  await click('Redo')
  assert.deepEqual(await csv('Download'), out)
  console.log(
    'PASS keyboard selection, hidden columns, sorted paste, row selection, undo, redo and file',
  )
  await grid.scrollIntoViewIfNeeded()
  const a = await cell('ID', 1).boundingBox(),
    b = await cell('Contact', 2).boundingBox()
  await page.mouse.move(a.x + 10, a.y + 12)
  await page.mouse.down()
  await page.mouse.move(b.x + 20, b.y + 10, { steps: 8 })
  await page.mouse.up()
  assert.equal(await count(), 4)
  assert.equal(await field('Edit cell').count(), 0)
  await page.keyboard.press('Control+c')
  assert.match(await clipboard(), /001\tone@example.org/)
  await paste(cell('Contact', 2), 'same')
  await scope.getByRole('alert').waitFor()
  assert.match(await scope.getByRole('alert').innerText(), /Duplicate key/)
  await click('Clear cell selection')
  assert.equal(await count(), 0)
  assert.deepEqual(await csv('Download'), out)
  await click('Select cells')
  await grid.getByRole('checkbox', { name: 'Live 1' }).click()
  assert(await grid.getByRole('checkbox', { name: 'Live 1' }).isChecked())
  assert.equal(await count(), 1)
  await paste(grid.getByRole('checkbox', { name: 'Live 1' }), 'FALSE\t2024-01-04\nTRUE\t2024-01-05')
  await idle()
  out = await csv('Download')
  assert.equal(out[0].Live, 'FALSE')
  assert.equal(out[1].Day, '2024-01-05')
  console.log(
    'PASS mouse drag, validation failure without partial updates, checkbox as paste anchor',
  )
  await page.setViewportSize({ width: 340, height: 760 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang, [['sample.csv', 'ID,Name\n01,A\n02,B']])
    await click('Select cells')
    await cell('Name', 1).click()
    await cell('Name', 2).click()
    assert.equal(await count(), 2)
    await click('Copy cells')
    await scope.getByText(tr('Copied'), { exact: true }).waitFor()
    assert.equal((await clipboard()).replace(/\r/g, ''), 'A\nB')
    if (lang === 'de') await shot('cells-de')
    await click('Paste cells')
    await input(tr('Paste cells')).fill('X')
    await click('Replace cells')
    await closeWait()
    assert.deepEqual(
      (await csv('Download')).map((r) => r.Name),
      ['X', 'X'],
    )
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS narrow layouts, tap selection, range tools and fill in five languages without uploads',
  )
} finally {
  await browser.close()
}
