import { chromium } from 'playwright'
import { read, utils, write } from '@e965/xlsx'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  proxy:
    base.startsWith('https:') && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
})
const p = await browser.newPage({ viewport: { width: 1280, height: 920 } })
const errors = [],
  requests = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  const url = new URL(r.url())
  if (['blob:', 'data:'].includes(url.protocol)) return
  if (url.origin !== base) errors.push(url.origin)
  if (r.method() === 'GET') return
  if (
    !/^\/api\/payments\/(access|status)$/.test(url.pathname) ||
    Object.keys(r.postDataJSON()).sort().join() !== 'batch,plan,tool'
  )
    errors.push(url.pathname)
  else requests.push(r.postDataJSON())
})
const meter = async (n) =>
  p
    .locator('.exportMeter strong')
    .filter({ hasText: n + ' / 3' })
    .waitFor()
const open = async (path) => {
  const response = await p.goto(base + path)
  assert.equal(response.status(), 200)
  await p.locator('#root[data-ready]').waitFor()
}
const start = p.locator('.reports fieldset .btn')
const preview = async () => {
  await start.click()
  await p.locator('.reportScroll,.redError').first().waitFor()
  assert.deepEqual(await p.locator('.redError').allTextContents(), [])
}
const download = async () => {
  const [dl] = await Promise.all([
    p.waitForEvent('download'),
    p.locator('.reportAnchor .btn').click(),
  ])
  assert.equal(await dl.failure(), null)
  const book = read(readFileSync(await dl.path()))
  return book.SheetNames.map((name) => utils.sheet_to_json(book.Sheets[name], { header: 1 }))
}
const fit = async () =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), p.url())
const stock = '/inventory-reorder-calculator',
  abc = '/abc-inventory-analysis'
try {
  for (const lang of ['', '/zh', '/es', '/ja', '/de', '/fr']) {
    for (const tool of [stock, abc]) {
      await open(lang + tool)
      await p.locator('.drop .link').click()
      await start.waitFor()
      await fit()
      if (lang === '/zh' && process.env.SCREEN_DIR)
        await p.screenshot({ path: process.env.SCREEN_DIR + tool + '.png' })
      await preview()
      await p.setViewportSize({ width: 320, height: 788 })
      await fit()
      const sheets = await download()
      if (tool === stock) {
        if (!lang)
          assert.match(await p.locator('.reportAnchor strong').innerText(), /60.*2 SKU.*237.00/)
        assert.equal(sheets.length, 3)
        assert.deepEqual(
          sheets[0].slice(1).map((r) => r.slice(0, 3)),
          [
            ['Elm', 'A01', 36],
            ['North', 'C03', 24],
          ],
        )
        assert.equal(sheets[1][1][3], 153)
        assert.equal(sheets[2].length, 4)
      } else {
        assert.equal(sheets.length, 2)
        assert.deepEqual(
          sheets[0].slice(1).map((r) => r[1]),
          ['A', 'B', 'C'],
        )
        assert.equal(sheets[0][1][2], 800)
      }
      await meter(3)
      await p.setViewportSize({ width: 1280, height: 920 })
    }
    console.log(lang || 'en', 'sample workbook, responsive preview and free usage PASS')
  }
  assert.deepEqual(requests, [])
  await open('/zh' + stock)
  const input = p.locator('input[type=file]')
  const upload = async (text) =>
    input.setInputFiles({ name: 'stock.csv', mimeType: 'text/csv', buffer: Buffer.from(text) })
  await upload('货号,库存,销量\nX,1,30\nX,2,0')
  await start.click()
  await p.locator('[role=alert]').filter({ hasText: 'SKU' }).waitFor()
  await p.locator('.reports .link').first().click()
  await upload('货号,库存,销量,箱规,成本价,供应商\n001,2,30,6,1.25,=private_supplier')
  await preview()
  await p.locator('input[type=number]').first().fill('60')
  await start.waitFor()
  assert.equal(await p.locator('.reportAnchor .btn').count(), 0)
  await preview()
  const [orders] = await download()
  assert.deepEqual(orders[1].slice(0, 7), ['=private_supplier', '001', 12, 6, 0, 1.25, 15])
  await meter(2)
  await download()
  await meter(2)
  await open(abc)
  const wb = utils.book_new()
  utils.book_append_sheet(
    wb,
    utils.aoa_to_sheet([
      ['SKU', 'Revenue', 'Currency'],
      ['A', 5, 'EUR'],
      ['A', 75, 'EUR'],
      ['B', 20, 'EUR'],
    ]),
    'Sales',
  )
  await input.setInputFiles({
    name: 'abc.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: write(wb, { bookType: 'xlsx', type: 'buffer' }),
  })
  await preview()
  const [rank] = await download()
  assert.deepEqual(rank[1], ['A', 'A', 80, 'EUR', 80, 80])
  await meter(1)
  assert.deepEqual(
    requests.map((r) => r.tool),
    ['reorder', 'abc'],
  )
  await download()
  await meter(1)
  await open(abc)
  await upload('SKU,Gross sales,Net sales\nP,3.00,2.00')
  await start.click()
  await p.getByRole('alert').filter({ hasText: 'required field' }).waitFor()
  await p.getByRole('combobox', { name: 'Revenue', exact: true }).click()
  await p.getByRole('option', { name: 'Net sales', exact: true }).click()
  await preview()
  assert.equal((await download())[0][1][2], 2)
  await meter(0)
  for (const [tool, csv] of [
    [stock, 'SKU,Stock,Units sold\nQ,2,5'],
    [abc, 'SKU,Revenue\nR,17.30'],
  ]) {
    await open(tool)
    await upload(csv)
    await start.click()
    await p.locator('.resultLock .btn').waitFor()
    assert.equal(await p.locator('.reportTabs, .reportScroll tbody tr').count(), 0)
    await p.locator('.resultLock .btn').click()
    const modal = p.locator('dialog.exportPay')
    await modal.getByText('Pay $1.00', { exact: true }).waitFor()
    for (const price of ['$1.00', '$2.99', '$5.99'])
      assert.ok((await modal.innerText()).includes(price))
    await modal.getByText('Back to preview').click()
    await p.locator('.resultLock .btn').waitFor()
  }
  console.log('PASS ambiguous revenue mapping, both paywalls and retained preview, no checkout')
  for (const r of requests) assert.match(r.batch, /^[a-f0-9-]{36}$/)
  assert.deepEqual(errors, [])
  console.log(
    'PASS CSV and XLSX, duplicates, recalculation, leading zero, formula-like text, allowance and privacy',
  )
} finally {
  await browser.close()
}
