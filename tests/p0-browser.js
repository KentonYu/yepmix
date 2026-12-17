import { toolSlugs } from '../src/offers.ts'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { unzipSync } from 'fflate'
import { utils, write } from '@e965/xlsx'
import { openWorkbook } from '../src/excel.js'
const tools = [
  'split-excel-by-column',
  'remove-duplicates-csv',
  'excel-lookup-merge',
  'bulk-barcode-generator',
  'compare-excel-files',
  'merge-csv-files',
]

const folder = await mkdtemp(tmpdir() + '/yepmix-')
console.log('Output:', folder)
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
})
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
  })
  async function choose(label, option) {
    await page.getByRole('combobox', { name: label, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).click()
  }
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 280))
  })
  const go = async (slug = '') => {
    await page.goto((process.env.YEPMIX_URL || 'http://127.0.0.1:4173') + '/' + slug)
    await page.waitForTimeout(120)
  }
  const click = (t) => page.getByRole('button', { name: t, exact: true }).click()
  async function download(label) {
    const [item] = await Promise.all([page.waitForEvent('download'), click(label)])
    await item.saveAs(folder + '/' + item.suggestedFilename())
    return readFile(await item.path())
  }
  const snap = async (name) => page.screenshot({ path: folder + '/' + name + '.png' })
  await go()
  assert.equal(await page.locator('.card').count(), Object.keys(toolSlugs).length)
  await snap('home')
  await click('Favorite Split Excel by Column')
  await page.locator('aside a[href="#favorites"]').click()
  assert.equal(await page.locator('.card').count(), 1)
  for (const slug of tools) {
    await go(slug)
    if (['compare-excel-files', 'merge-csv-files'].includes(slug)) await click('Advanced')
    if (slug === 'split-excel-by-column') await snap('split')
    if (await page.locator('.drop').count()) {
      await click('Try a sample')
      await page.locator('.export').first().waitFor()
      if (slug === 'excel-lookup-merge') await snap('lookup')
      if (slug === 'bulk-barcode-generator') {
        assert.equal((await download('Download PDF')).subarray(0, 4).toString(), '%PDF')
        assert.equal(Object.keys(unzipSync(await download('SVG ZIP'))).length, 3)
      } else if (slug.includes('split')) {
        const entries = unzipSync(await download('Download ZIP'))
        assert.equal(Object.keys(entries).length, 4)
        if (slug.includes('excel'))
          assert.equal(openWorkbook(entries['001-A.xlsx'])[0].rows[0][0], '00001')
      } else {
        await download('Download CSV')
        const rows = openWorkbook(await download('Download Excel'))[0].rows
        if (slug.includes('lookup')) assert.deepEqual(rows[0], ['A01', '12', '45'])
      }
    }
    await page.setViewportSize({ width: 360, height: 800 })
    await page.waitForTimeout(60)
    if (slug === 'bulk-barcode-generator') await snap('mobile')
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      errors.push('Mobile overflow ' + slug)
    await page.setViewportSize({ width: 1280, height: 860 })
    console.log('Checked', slug)
  }
  const upload = (files) => page.locator('input[type=file]').setInputFiles(files)
  const file = (name, txt) => ({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(txt),
  })
  await go('remove-duplicates-csv')
  await upload(file('clients.csv', 'id;email\n01;Test\n02;test\n03;abc'))
  await page.getByLabel('id', { exact: true }).uncheck()
  await page.getByLabel('Ignore case').check()
  assert.match((await download('Download CSV · removed')).toString(), /02,test/)
  await go('split-excel-by-column')
  const wb = utils.book_new()
  for (const sheet of ['First', 'Second'])
    utils.book_append_sheet(
      wb,
      utils.aoa_to_sheet([
        ['ID', 'City'],
        ['001', sheet],
        ['002', 'Paris'],
      ]),
      sheet,
    )
  await upload(file('cities.xlsx', write(wb, { type: 'buffer', bookType: 'xlsx' })))
  await choose('Worksheet 1', 'Second')
  await choose('Split by', 'City')
  const entries = unzipSync(await download('Download ZIP'))
  assert.equal(openWorkbook(entries['001-Second.xlsx'])[0].rows[0][0], '001')
  await choose('Split method', 'By row count')
  await page.getByLabel('Rows per file').fill('1')
  assert.equal(openWorkbook(await download('One workbook')).length, 2)
  await go('bulk-barcode-generator')
  await page.locator('.paste summary').click()
  await page.locator('textarea').fill('4006381333931\n4006381333930')
  await click('Generate labels')
  await choose('Barcode type', 'EAN-13')
  await page.getByText(/1 label · 1 invalid row/).waitFor()
  await go('margin-calculator')
  await page.getByLabel('Cost per item').fill('45')
  assert.match(await page.locator('.results').innerText(), /55.00%/)
  await page.locator('.bulk summary').click()
  await page.locator('.exportMeter strong').filter({ hasText: '0 / 3' }).waitFor()
  await download('Download template')
  await upload(file('costs.csv', 'SKU,Cost per item,Selling price\n001,40,100'))
  await page.locator('dialog .plans').waitFor()
  await click('Back to preview')
  await page.route('**/api/payments/access', (route) => {
    assert.equal(route.request().postDataJSON().tool, 'margin')
    return route.fulfill({ json: { state: 'paid', plan: 'day', expires: Date.now() + 86400000 } })
  })
  const [batch] = await Promise.all([
    page.waitForEvent('download'),
    upload(file('costs.csv', 'SKU,Cost per item,Selling price\n001,40,100')),
  ])
  assert.match((await readFile(await batch.path())).toString(), /001,40,100,60.00%/)
  assert.deepEqual(errors, [])
  console.log('PASS new tools, advanced modes, downloads and bulk calculations')
} finally {
  await browser.close()
}
