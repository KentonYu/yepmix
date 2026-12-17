import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PDFDocument } from 'pdf-lib'
import { read, utils } from '@e965/xlsx'
import { unzipSync } from 'fflate'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(base.startsWith('https:') && process.env.HTTPS_PROXY
    ? { proxy: { server: process.env.HTTPS_PROXY } }
    : {}),
})
const p = await browser.newPage({ viewport: { width: 1280, height: 850 }, locale: 'zh-CN' })
const errors = [],
  ocr = []
p.setDefaultTimeout(22000)
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  const u = new URL(r.url())
  if (!['http:', 'https:'].includes(u.protocol)) return
  if (u.origin !== base) errors.push(u.origin)
  if (u.pathname.startsWith('/ocr/')) ocr.push(u.pathname)
  if (r.method() !== 'GET') {
    if (
      !/^\/api\/payments\/(access|status)$/.test(u.pathname) ||
      Object.keys(r.postDataJSON()).sort().join() !== 'batch,plan,tool'
    )
      errors.push(u.pathname)
  }
})
const go = async (path) => {
  const response = await p.goto(base + path)
  assert.equal(response.status(), 200, path)
  await p.locator('#root[data-ready]').waitFor()
}
const button = (name) => p.getByRole('button', { name, exact: true })
const snap = async (name) => {
  if (process.env.SCREEN_DIR)
    await p.screenshot({ path: process.env.SCREEN_DIR + '/zh-' + name + '.png' })
}
const meter = (n) =>
  p
    .locator('.exportMeter strong')
    .filter({ hasText: n + ' / 3' })
    .waitFor()
const download = async (btn) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), btn.click()])
  assert.equal(await dl.failure(), null)
  return readFile(await dl.path())
}
const upload = (name, mimeType, buffer) =>
  p.locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer })
const csv = (text) => upload('客户明细.csv', 'text/csv', Buffer.from('\uFEFF' + text))
try {
  for (const [kind, target] of [
    ['', '/zh/split-csv-by-column'],
    ['/pdftext', '/zh/pdf-to-text-ocr'],
    ['/day', '/zh'],
    ['/month', '/zh/help#pro'],
  ]) {
    const response = await p.goto(base + '/zh/checkout/return' + kind)
    assert.equal(response.status(), 200)
    assert.equal(await p.locator('html').getAttribute('lang'), 'zh')
    await p.locator('a[href="' + target + '"]').waitFor()
  }
  console.log('PASS production-style Chinese payment return routes')
  await go('/pdf-to-text-ocr#example')
  await p.locator('.dropdown.language').click()
  await p.getByRole('option', { name: '简体中文' }).click()
  await p.waitForURL(base + '/zh/pdf-to-text-ocr#example')
  await go('/zh')
  await snap('home')
  const search = p.getByLabel('搜索工具', { exact: true })
  for (const [q, slug] of [
    ['PDF转图片', 'pdf-to-images'],
    ['CSV去重', 'remove-duplicates-csv'],
    ['账龄', 'accounts-receivable-aging'],
    ['打码', 'image-redactor'],
  ]) {
    await search.fill(q)
    await p.locator('.card a[href="/zh/' + slug + '"]').waitFor()
  }
  await search.fill('')
  await p.setViewportSize({ width: 360, height: 790 })
  await snap('mobile')
  assert.equal(ocr.length, 0)
  await go('/zh/accounts-receivable-aging')
  await csv('客户名称,发票号码,到期日,未收余额,币种\n北辰商行,0003,2024-02-29,123.45,CNY')
  await p.locator('.reports input[type=date]').fill('2024-03-31')
  await button('预览报告').click()
  await p.locator('.reportTabs button').last().click()
  await p.getByText('北辰商行', { exact: true }).waitFor()
  await snap('aging')
  const book = read(await download(p.locator('.reportAnchor .btn')))
  assert.deepEqual(book.SheetNames, ['汇总', '明细'])
  assert.deepEqual(utils.sheet_to_json(book.Sheets['明细'], { header: 1 })[1], [
    1,
    '北辰商行',
    '0003',
    'CNY',
    '2024-02-29',
    '2024-03-31',
    31,
    '31–60',
    123.45,
  ])
  await meter(2)
  await go('/zh/bank-transaction-categorizer')
  await csv(
    '日期,摘要,支出,收入,币种\n2026-03-03,顺丰速运,12.00,,CNY\n2026-03-05,线上商城,,88.01,CNY',
  )
  await p.locator('.reports textarea').fill('运费＝顺丰，邮政\n销售 = 商城')
  await button('预览报告').click()
  await p.locator('.reportTabs button').last().click()
  await p.getByText('运费', { exact: true }).waitFor()
  await p.getByText('商城', { exact: true }).waitFor()
  await go('/zh/duplicate-payment-finder')
  await csv(
    '收款方,交易日期,交易金额,交易编号,币种\n北辰,2026-01-01,50,0007,CNY\n北辰,2026-01-02,50,0007,CNY',
  )
  await button('预览报告').click()
  await p
    .getByText(/编号重复/)
    .first()
    .waitFor()
  console.log(
    'PASS navigation, mixed Chinese searches, all three Chinese finance reports and Excel verification',
  )
  await go('/zh/batch-pdf-watermark')
  await button('试用示例').click()
  await p.locator('.stampPaper img').waitFor()
  assert.equal(await p.getByLabel('水印文字').inputValue(), '草稿')
  await snap('mark')
  const zip = unzipSync(await download(button('下载 ZIP')))
  const marked = Object.entries(zip).find(([name]) => name.endsWith('.pdf'))[1]
  assert.ok((await PDFDocument.load(marked)).getPageCount() > 0)
  await meter(2)
  console.log('PASS watermark ZIP with Chinese draft and free sample')
  await go('/zh/images-to-pdf')
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1320
    c.height = 620
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = 'black'
    ctx.font = '64px sans-serif'
    ctx.fillText('销售订单确认单', 110, 150)
    ctx.fillText('订单编号 20260318', 110, 300)
    ctx.fillText('上海市  产品数量  90', 110, 450)
    return c.toDataURL().split(',')[1]
  })
  await upload('订单截图.png', 'image/png', Buffer.from(png, 'base64'))
  await button('生成预览').click()
  await p.locator('.batchPaper img').waitFor()
  const pdf = await download(p.locator('.batchDownload'))
  assert.equal((await PDFDocument.load(pdf)).getPageCount(), 1)
  await meter(1)
  assert.equal(ocr.length, 0)
  await go('/zh/pdf-to-text-ocr')
  await upload('订单扫描件.pdf', 'application/pdf', pdf)
  await button('生成预览').click()
  await p.locator('.pdfBatch textarea').waitFor({ timeout: 60000 })
  const txt = (await download(p.locator('.batchDownload'))).toString()
  console.log('OCR', txt.trim())
  assert.ok(ocr.some((s) => s.includes('chi_sim')))
  assert.match(txt, /销售订单确认单/)
  assert.match(txt, /订单编号\s*20260318/)
  assert.match(txt, /上海市\s*产品数量\s*90/)
  await meter(0)
  await snap('ocr')
  await download(p.locator('.batchDownload'))
  await meter(0)
  await go('/zh/pdf-to-images')
  await upload('扫描.pdf', 'application/pdf', pdf)
  await button('生成预览').click()
  await p.locator('.batchDownload').click()
  await button('返回预览').waitFor()
  await snap('paywall')
  await button('返回预览').click()
  assert.deepEqual(errors, [])
  console.log(
    'PASS Chinese image to PDF, local Chinese OCR, repeat export and paywall without checkout',
  )
} catch (e) {
  console.error(p.url(), errors, await p.locator('.redError').allTextContents())
  await snap('failure')
  throw e
} finally {
  await browser.close()
}
