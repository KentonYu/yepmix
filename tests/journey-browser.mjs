import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import Papa from 'papaparse'
import assert from 'node:assert/strict'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = new URL(base).hostname === 'yepmix.com'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
const dest = process.env.YM_SHOTS
if (dest) await mkdir(dest, { recursive: true })
const fixture =
  'ID,Store,Name,Notes\r\n001,West,Ada,"hello, world"\r\n002,East,Lin,"a\nb"\r\n003,West,Lou,OK'
const parse = (text) => Papa.parse(text, { header: true, skipEmptyLines: true }).data
const expected = parse(fixture)
async function journey(width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: width < 500,
    hasTouch: width < 500,
  })
  const page = await context.newPage()
  const label = (live ? 'public' : 'built') + '-' + width
  page.setDefaultTimeout(live ? 20000 : 7000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url() === base + '/api/payments/access') {
      const body = r.postDataJSON()
      assert.deepEqual(Object.keys(body).sort(), ['batch', 'plan', 'tool'])
      assert.match(body.batch, /^[a-f0-9-]{36}$/)
      assert.equal(body.plan, 'single')
      return
    }
    if (r.method() !== 'GET' || new URL(r.url()).origin !== base)
      errors.push(r.method() + ' ' + new URL(r.url()).origin)
  })
  const role = (type, name) => page.getByRole(type, { name, exact: typeof name === 'string' })
  const button = (name) => role('button', name)
  const choose = async (key, value) => {
    await role('combobox', key).click()
    await role('option', value).click()
  }
  const shot = async (name) => {
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      label + ' overflow ' + name,
    )
    if (dest)
      await page.screenshot({
        animations: 'disabled',
        path: dest + '/journey-' + label + '-' + name + '.png',
      })
  }
  const csv = async (buttonName, data) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      button(buttonName).click(),
    ])
    await chooser.setFiles({ name: 'orders.csv', mimeType: 'text/csv', buffer: Buffer.from(data) })
  }
  const download = async (target) => {
    const [file] = await Promise.all([page.waitForEvent('download'), target.click()])
    assert.equal(await file.failure(), null)
    return readFile(await file.path())
  }
  const search = role('searchbox', 'Search tools')
  async function home() {
    await page.goto(base + '/', { waitUntil: 'networkidle' })
    await search.waitFor()
  }
  const editor = role('link', /^CSV Editor /)
  try {
    await home()
    await shot('home')
    await search.fill('split by rows')
    const split = role('link', /^Split CSV by Column /)
    await split.waitFor()
    await shot('search')
    const baseline = (await split.getAttribute('href')).endsWith('/split-csv-by-column')
    if (!live) assert(!baseline)
    await split.click()
    if (!baseline) {
      await page.locator('button[aria-pressed=true]').filter({ hasText: 'Advanced' }).waitFor()
      await button('Choose files').waitFor()
      await shot('advanced')
    } else await button('Advanced').click()
    await csv('Choose files', fixture)
    await page.getByLabel('Rows per file', { exact: true }).fill('2')
    await button('Preview files').click()
    const parts = unzipSync(await download(button('Download ZIP')))
    const byRow = Object.keys(parts)
      .sort()
      .map((key) => parse(strFromU8(parts[key])))
    assert.deepEqual(
      byRow.map((rows) => rows.length),
      [2, 1],
    )
    assert.deepEqual(byRow.flat(), expected)
    console.log(label, 'row split verified, including quoted newline')
    await button('Start over').click()
    await button('Quick').click()
    await button('Choose CSV file').waitFor()
    await shot('split')
    await csv('Choose CSV file', 'ID,Store\n001,West,extra\n002,East')
    const alert = page.getByRole('alert')
    await alert.waitFor()
    console.log(label, 'error recovery', await alert.innerText())
    await shot('error')
    await csv('Replace file', fixture)
    await choose('Split by column', 'Store')
    await page.getByText('001-West.csv', { exact: true }).click()
    await shot('groups')
    await button('Prepare ZIP').click()
    const zip = unzipSync(await download(button('Download ZIP')))
    assert.deepEqual(Object.keys(zip).sort(), ['001-West.csv', '002-East.csv'])
    for (const [key, bytes] of Object.entries(zip)) {
      const rows = parse(strFromU8(bytes))
      assert.deepEqual(
        rows,
        expected.filter((r) => key.includes(r.Store)),
      )
    }
    await button('Try download again').waitFor()
    await shot('result')
    const priceLink = page.locator('.rate a')
    const popup = (await priceLink.getAttribute('target')) === '_blank'
    if (!baseline) assert(popup)
    const pricePage = popup
      ? (await Promise.all([page.waitForEvent('popup'), priceLink.click()]))[0]
      : page
    if (!popup) await priceLink.click()
    await pricePage.getByRole('heading', { name: 'Prices in USD' }).waitFor()
    if (dest) await pricePage.screenshot({ path: dest + '/journey-' + label + '-price.png' })
    const pricing = await pricePage.locator('main').innerText()
    for (const price of ['$1.00', '$2.99', '$5.99']) assert(pricing.includes(price))
    if (popup) {
      await pricePage.close()
      assert.deepEqual(unzipSync(await download(button('Try download again'))), zip)
    } else await page.goBack({ waitUntil: 'networkidle' })
    console.log(
      label,
      'ZIP matches all fields, retry after pricing',
      await button('Try download again').isVisible(),
    )
    await shot('back')
    await home()
    if (!baseline) {
      await search.fill('javascript')
      await search.press('Enter')
      await csv('Choose files', fixture)
      await page.locator('.stScript textarea').waitFor()
      await home()
      await search.fill('vcard')
      await shot('vcard')
    } else await search.fill('csv editor')
    await editor.click()
    await button('Choose files').waitFor()
    await shot('import')
    await csv('Choose files', fixture)
    await page.locator('.stGridView').waitFor()
    await shot('grid')
    if (!baseline && width < 500) {
      await button(/^View table/).click()
      assert((await page.locator('.stGridView').boundingBox()).y < 100)
    }
    const query = role('searchbox', 'Search')
    await query.fill('West')
    await query.press('Enter')
    await page.locator('.stGridView tbody tr').nth(2).waitFor({ state: 'detached' })
    const box = page.locator('.stExport')
    if (!baseline && width < 500) await button('Export ↓').click()
    else await box.scrollIntoViewIfNeeded()
    console.log(label, 'export after search', (await box.innerText()).slice(0, 150))
    await shot('export')
    if (baseline) {
      const rows = parse((await download(button('Download').first())).toString())
      console.log(
        label,
        'actual CSV row IDs',
        rows.map((r) => r.ID),
      )
      assert.deepEqual(rows, expected)
    } else {
      await button('Matching rows · 2 →').click()
      assert.match(await box.innerText(), /vCard/)

      await shot('contacts')
      const vcf = (await download(button('Download').first())).toString()
      assert.deepEqual(vcf.match(/FN:.+/g), ['FN:Ada', 'FN:Lou'])
      console.log(label, 'VCF contains only the two West contacts')
    }
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log(
      label,
      page.url(),
      (await page.locator('main').allInnerTexts()).join('').slice(0, 1100),
      errors,
    )
    throw e
  } finally {
    await context.close()
  }
}
try {
  for (const size of [
    [1366, 850],
    [390, 844],
  ])
    await journey(...size)
} finally {
  await browser.close()
}
