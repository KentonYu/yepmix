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
async function shot(name) {
  if (process.env.YM_SHOTS)
    await page.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
}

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
const rawbtn = (label) => dialog.getByRole('button', { name: label, exact: true })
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
const current = async () => page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
const grab = (label) =>
  process.env.YM_SHOTS && page.screenshot({ path: process.env.YM_SHOTS + '/' + label + '.png' })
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
  await cell('ID', 1).focus()
  await page.keyboard.press('Space')
  await input('Secret').fill('private update')
  await page.keyboard.press('Escape')
  await click('Keep editing')
  assert.equal(await input('Secret').inputValue(), 'private update')
  await select('Live', 'FALSE')
  await grab('row-desktop')
  await click('Save and close')
  await closeWait()
  assert.equal((await csv('Download'))[0].Secret, 'private update')
  assert.equal((await csv('Download'))[0].Live, 'FALSE')
  assert(await btn('Save steps').isDisabled())
  await click('Undo')
  assert.equal((await csv('Download'))[0].Live, 'yes')
  await click('New record')
  await input('ID').fill('001')
  await rawbtn('Save and close').click()
  await dialog.getByRole('alert').waitFor()
  assert.match(await dialog.getByRole('alert').innerText(), /Duplicate key/)
  await input('ID').fill('004')
  await input('Contact').pressSequentially('a/b')
  assert.equal(await input('Contact').inputValue(), 'a/b')
  await input('Contact').press('Enter')
  await closeWait()
  assert.equal((await csv('Download'))[3].ID, '004')
  await cell('ID', 1).focus()
  await page.keyboard.press('ArrowRight')
  assert.equal(await current(), 'Contact 1')
  await page.keyboard.press('Enter')
  await field('Edit cell').fill('edited')
  await field('Edit cell').press('Tab')
  await idle()
  await cell('Cost', 1).evaluate(
    (el) => el === document.activeElement || Promise.reject(Error('Tab focus lost')),
  )
  assert.equal((await csv('Download'))[0].Contact, 'edited')
  await cell('Cost', 1).focus()
  await page.keyboard.press('Control+ArrowDown')
  assert.equal(await current(), 'Cost 4')
  await page.keyboard.press('Control+ArrowLeft')
  assert.equal(await current(), 'ID 4')
  await page.keyboard.press('c')
  await dialog.waitFor()
  await input('ID').fill('123')
  await page.keyboard.press('Escape')
  await click('Discard')
  await closeWait()
  assert.equal((await csv('Download')).length, 4)
  await cell('ID', 2).focus()
  await page.keyboard.press('Shift+ArrowDown')
  await btn('Export selected (2)').waitFor()
  assert.deepEqual(
    (await csv('Export selected (2)')).map((r) => r.ID),
    ['002', '003'],
  )
  await select('Selection format', 'Excel')
  const ws = read(await file('Export selected (2)')).Sheets.Data
  assert.equal(ws.A3.v, '003')
  assert.equal(ws.A4, undefined)
  await click('Copy visible cells')
  await scope.getByText('Copied', { exact: true }).waitFor()
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  assert(!clip.includes('Private-'))
  assert(clip.includes('three@example.org'))
  await click('Merge selected')
  await rawbtn('Set as primary · 3').click()
  await rawbtn('Cost · 2').click()
  await grab('merge-desktop')
  await rawbtn('Merge selected · 2 → 1').click()
  await closeWait()
  const merged = await csv('Download')
  assert.equal(merged.length, 3)
  assert.equal(merged[1].Cost, '4')
  assert.equal(merged[1].ID, '003')
  await click('Undo')
  assert.equal((await csv('Download')).length, 4)
  await paste(cell('Contact', 1), 'single update')
  await idle()
  assert.equal((await csv('Download'))[0].Contact, 'single update')
  await paste(
    cell('Contact', 1),
    'ID\tContact\tAdded\tIgnore\n005\tTest\t"line 1\nline 2"\tx\n006\tOther\tend\ty',
  )
  await click('Map columns')
  await select('Destination column · 4 · Ignore', 'Skip column')
  await grab('paste-desktop')
  await click('Append rows · 2')
  await closeWait()
  const pasted = await csv('Download')
  assert.equal(pasted[4].Added, 'line 1\nline 2')
  assert.equal(pasted[5].Contact, 'Other')
  assert.equal(pasted[5].Ignore, undefined)
  await click('Undo')
  assert.equal((await csv('Download')).length, 4)
  await click('Redo')
  assert.deepEqual(await csv('Download'), pasted)
  const many = [
    [
      'long.csv',
      'ID,City\n' +
        Array.from({ length: 65 }, (_, i) => i + ',' + (i % 2 ? 'Rome' : 'Paris')).join('\n'),
    ],
  ]
  await open('en', many)
  await cell('ID', 1).click()
  await field('Edit cell').press('Escape')
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'ID 1')
  await page.keyboard.press('Enter')
  await field('Edit cell').fill('changed')
  await field('Edit cell').press('Enter')
  await idle()
  assert.equal(await cell('ID', 1).innerText(), 'changed')
  await cell('ID', 1).press('Control+z')
  await idle()
  assert.equal(await cell('ID', 1).innerText(), '0')
  await cell('ID', 1).press('Control+Shift+z')
  await idle()
  assert.equal(await cell('ID', 1).innerText(), 'changed')
  await click('Undo')
  await row(1).scrollIntoViewIfNeeded()
  const start = await row(1).boundingBox(),
    end = await row(4).boundingBox()
  await page.mouse.move(start.x + 6, start.y + 6)
  await page.mouse.down()
  await page.mouse.move(end.x + 6, end.y + 6, { steps: 14 })
  await page.mouse.up()
  assert.equal(await btn('Export selected (4)').count(), 1)
  await click('Clear selection')
  await cell('ID', 1).press('Control+f')
  await grid.getByRole('searchbox').fill('Paris')
  await grid.getByRole('searchbox').press('Enter')
  await btn('Export matches').waitFor()
  await cell('ID', 1).press('Control+a')
  await btn('Export selected (33)').waitFor()
  await click('Merge selected')
  await dialog.getByRole('spinbutton', { name: 'Page' }).fill('7')
  await dialog.getByRole('spinbutton', { name: 'Page' }).press('Enter')
  await rawbtn('Set as primary · 65').waitFor()
  await rawbtn('Primary row · 1').waitFor()
  await page.keyboard.press('Escape')
  await closeWait()
  await row(3).uncheck()
  assert.deepEqual(
    (await csv('Export selected (32)')).map((r) => r.ID),
    Array.from({ length: 33 }, (_, i) => String(i * 2)).filter((x) => x !== '2'),
  )
  await cell('ID', 1).press('Control+a')
  await btn('Export selected (33)').waitFor()
  await cell('ID', 1).press('Control+a')
  await btn('Export selected (33)').waitFor({ state: 'hidden' })
  await cell('ID', 1).press('p')
  await panel.waitFor()
  assert.equal(await panel.locator('.stName').last().innerText(), 'New column')
  await click('Cancel')
  await page.setViewportSize({ width: 320, height: 740 })
  for (const lang of ['en', 'de', 'fr', 'es', 'ja']) {
    await open(lang)
    await click('New record')
    await input('ID').fill('new')
    await grab('row-' + lang)
    await click('Save and close')
    await closeWait()
    assert.equal((await csv('Download'))[3].ID, 'new')
    await click('Paste rows')
    await input(tr('Paste rows')).fill('ID\tExtra\n004\tx')
    await click('Map columns')
    await grab('paste-' + lang)
    await click(tr('Append rows') + ' · 1')
    await closeWait()
    assert.equal((await csv('Download'))[4].Extra, 'x')
    await row(1).check()
    await row(2).check()
    await click('Merge selected')
    await grab('merge-' + lang)
    await toggle('Delete secondary rows')
    await click(tr('Merge selected') + ' · 2 → 2')
    await closeWait()
    assert.equal((await csv('Download')).length, 5)
    console.log(lang, 'OK')
  }
  assert.deepEqual(errors, [])
  console.log(
    'Record forms, merge, paging, clipboard, keyboard, checked exports and locales passed',
  )
} catch (e) {
  await grab('row-fail')
  console.log(errors, await current())
  throw e
} finally {
  await browser.close()
}
