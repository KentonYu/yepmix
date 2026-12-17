import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { read, utils } from '@e965/xlsx'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium' })
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
async function test(slug, header, line, n, verify) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.url().startsWith('blob:') || r.url().startsWith('data:')) return
    if (!r.url().startsWith(base + '/') || (r.method() !== 'GET' && r.postData()?.length > 220))
      errors.push(new URL(r.url()).pathname)
  })
  await page.goto(base + '/zh/' + slug)
  await page.locator('#root[data-ready]').waitFor()
  const file = [header, ...Array.from({ length: n }, (_, i) => line(i))].join('\r\n')
  const mark = Date.now()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'scale.csv', mimeType: 'text/csv', buffer: Buffer.from(file) })
  await page.locator('.reports fieldset .btn').click()
  await page.locator('.reportScroll,.redError').first().waitFor()
  if (!verify) {
    assert.equal(await page.locator('.reportAnchor .btn').count(), 0)
    assert.equal(await page.locator('.redError').count(), 1)
    console.log('PASS', slug, n, 'limit', await page.locator('.redError').innerText())
  } else {
    assert.deepEqual(await page.locator('.redError').allTextContents(), [])
    const preview = Date.now()
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.reportAnchor .btn').click(),
    ])
    const saved = Date.now()
    const book = read(readFileSync(await dl.path()))
    const tables = book.SheetNames.map((name) =>
      utils.sheet_to_json(book.Sheets[name], { header: 1, defval: '' }).slice(1),
    )
    verify(...tables)
    console.log(
      'PASS',
      slug,
      'rows',
      tables.map((t) => t.length),
      'preview',
      preview - mark,
      'export',
      saved - preview,
    )
  }
  assert.deepEqual(errors, [])
  await page.close()
}
try {
  const order = [
    'order-profit-report',
    'Order,Channel,Sales,Refunds,Product cost,Shipping cost,Fees',
    (i) => 'O' + i + ',Shop,100.01,0.01,35,8,7',
  ]
  await test(...order, 10000, (items, summary) => {
    assert.equal(items.length, 10000)
    assert.deepEqual(summary, [['Shop', 10000, 1000000, 500000, 50]])
  })
  await test(...order, 10001)
  await test(
    'unpivot-spreadsheet',
    'ID,Q1,Q2,Q3,Q4,Q5',
    (i) => 'SKU' + i + ',1,2,3,4,5',
    10000,
    (items) => {
      assert.equal(items.length, 50000)
      assert.deepEqual(items.at(-1), ['SKU9999', 'Q5', '5'])
    },
  )
  await test(
    'unpivot-spreadsheet',
    'ID,Q1,Q2,Q3,Q4,Q5,Q6',
    (i) => 'SKU' + i + ',1,2,3,4,5,6',
    10000,
  )
} finally {
  await browser.close()
}
