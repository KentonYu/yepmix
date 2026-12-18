import { chromium } from 'playwright'
import { PDFDocument, degrees } from 'pdf-lib'
import { read, utils } from '@e965/xlsx'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 940 } })
  p.setDefaultTimeout(live ? 30000 : 10000)
  const checks = [],
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160))
  })
  p.on('request', (r) => {
    if (/^(blob:|data:)/.test(r.url())) return
    const url = new URL(r.url())
    if (
      url.origin !== base ||
      /INV-104|ACME|INV-00|PO-00|Casey|PrivateName|CaseID|secrettext|customer|recipient/i.test(
        r.url(),
      )
    )
      errors.push('unexpected URL')
    if (r.method() === 'GET') return
    if (!['/api/payments/access', '/api/payments/status'].includes(url.pathname))
      return errors.push(url.pathname)
    const body = r.postDataJSON()
    if (
      Object.keys(body).sort().join() !== 'batch,plan,tool' ||
      body.tool !== 'pdftables' ||
      !/^[0-9a-f-]{36}$/.test(body.batch)
    )
      errors.push('unexpected access data')
    if (url.pathname.endsWith('/access')) checks.push(body.batch)
  })
  const shot = async (n) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/table-' + n + '.png', fullPage: true })
  }
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const role = (kind, name) => p.getByRole(kind, { name, exact: typeof name === 'string' })
  const click = (name) => role('button', name).click()
  const choose = async (key, val) => {
    await role('combobox', key).click()
    await role('option', val).click()
  }

  const ready = async () => {
    await p.locator('.stampPaper img').waitFor()
    await p.locator('.stampPaper img').evaluate((img) => img.decode())
  }
  const left = (n) =>
    p
      .locator('.exportMeter strong')
      .filter({ hasText: n + ' / 3' })
      .waitFor()
  const download = async () => {
    const [d] = await Promise.all([p.waitForEvent('download'), click('Download Excel')])
    assert.equal(d.suggestedFilename(), 'pdf-tables.xlsx')
    const bytes = await readFile(await d.path())
    const book = read(bytes, { type: 'buffer' })
    const maps = book.SheetNames.map((name) =>
      utils.sheet_to_json(book.Sheets[name], { header: 1, defval: '' }),
    )
    return { book, maps }
  }
  const upload = (files) => p.locator('input[type=file]').setInputFiles(files)
  await p.goto(base + '/pdf-to-excel', { waitUntil: 'networkidle' })
  await left(3)
  await shot('start')
  await click('Try a sample')
  await ready()
  await shot('sample')
  const sample = await download()
  assert.equal(sample.maps.length, 1)
  assert.equal(sample.maps[0].length, 13)
  assert.deepEqual(sample.maps[0][1], ['00001', 'Folder', '1', '4.80', 'March.pdf', 1])
  assert.deepEqual(sample.maps[0][12], ['00012', 'Notebooks', '4', '1,240.00', 'April.pdf', 1])
  await left(3)
  assert.equal(checks.length, 0)
  await click('Start over')
  const fixture = async (name, pages, empty = false) => {
    const doc = await PDFDocument.create()
    for (let n = 0; n < pages; n++) {
      const page = doc.addPage([600, 780])
      if (n === 1) page.setRotation(degrees(90))
      page.drawText('Account statement', { x: 35, y: 730, size: 19 })
      const rows = [
        ['Account', 'Name', 'Quantity', 'Price'],
        ['00123', 'Casey Park', '2', '1,234.50'],
        ['00999', '', '6', '-16.20'],
        ['00789', '=1+1', '', '0.00'],
      ]
      rows.forEach((row, i) =>
        row.forEach((s, j) => {
          if (s) page.drawText(s, { x: [30, 150, 338, 480][j], y: 620 - 24 * i, size: 12 })
        }),
      )
      page.drawText('PrivateName', { x: 56, y: 28, size: 10 })
    }
    if (empty) doc.addPage([600, 780]).drawText('No tabular data', { x: 30, y: 300, size: 12 })
    return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
  }
  await upload([await fixture('PrivateName.pdf', 2, true), await fixture('b.pdf', 1)])
  await ready()
  await p.getByText('Pages without a table · 1').waitFor()
  await choose('Number format', '1,234.56')
  const cell = (row, col) => p.getByLabel('Row ' + row + ' · ' + col, { exact: true })
  await cell(2, 2).fill('Casey corrected')
  await click('Next table')
  await ready()
  await click('Previous table')
  await ready()
  assert.equal(await cell(2, 2).inputValue(), 'Casey corrected')
  for (const width of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width, height: 860 })
    await fit()
    if (width === 390) await shot('mobile')
  }
  const first = await download()
  assert.equal(first.maps.length, 1)
  const all = first.maps[0]
  assert.equal(all.length, 10)
  assert.deepEqual(all[0], ['Account', 'Name', 'Quantity', 'Price', 'Source PDF', 'Source page'])
  assert.deepEqual(all[1], ['00123', 'Casey corrected', 2, 1234.5, 'PrivateName.pdf', 1])
  assert.deepEqual(all[2], ['00999', '', 6, -16.2, 'PrivateName.pdf', 1])
  assert.deepEqual(all[3], ['00789', '=1+1', '', 0, 'PrivateName.pdf', 1])
  assert.deepEqual(all[4], ['00123', 'Casey Park', 2, 1234.5, 'PrivateName.pdf', 2])
  assert.deepEqual(all[9], ['00789', '=1+1', '', 0, 'b.pdf', 1])
  assert.equal(first.book.Sheets['Table 1'].B4.f, undefined)
  assert.equal(first.book.Sheets['Table 1'].A2.t, 's')
  await left(2)
  await download()
  await left(2)
  assert.equal(checks.length, 1)
  console.log(
    'PASS sample, three tables, missing page, rotated page, leading zeros, edits, numeric values, blanks, formula protection, repeat and mobile',
  )
  await p.getByLabel('Combine tables with matching headers').uncheck()
  await p.getByLabel('Add source file and page').uncheck()
  await p.getByLabel('Row 2', { exact: true }).uncheck()
  await click('Next table')
  await p.getByLabel('Include this table').uncheck()
  const separate = await download()
  assert.equal(separate.maps.length, 2)
  assert.equal(separate.maps[0].length, 3)
  assert.equal(separate.maps[1].length, 4)
  assert.deepEqual(separate.maps[0][1], ['00999', '', 6, -16.2])
  await left(2)
  await click('Start over')
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1400
    c.height = 900
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = 'black'
    ctx.font = '44px Arial'
    const rows = [
      ['Product', 'Units', 'Amount'],
      ['Coffee', '120', '340.00'],
      ['Water', '240', '480.00'],
      ['Juice', '100', '320.00'],
    ]
    rows.forEach((row, i) => row.forEach((s, j) => ctx.fillText(s, 90 + 440 * j, 140 + i * 110)))
    return c.toDataURL()
  })
  const doc = await PDFDocument.create()
  const img = await doc.embedPng(png)
  doc.addPage([700, 450]).drawImage(img, { x: 0, y: 0, width: 700, height: 450 })
  const scan = {
    name: 'scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  }
  await upload([scan])
  await p.getByRole('alert').filter({ hasText: 'No aligned tables' }).waitFor()
  await p.getByLabel('Use local OCR on missed pages').check()
  await upload([scan])
  await p.locator('.extractTable').waitFor({ timeout: 60000 })
  await ready()
  await shot('ocr')
  const scanned = await download()
  assert.ok(
    scanned.maps[0].some((row) => row.includes('Coffee') && row.includes('120')),
    JSON.stringify(scanned.maps),
  )
  await left(1)
  await cell(2, 1).fill('New value')
  await download()
  await left(1)
  assert.equal(await cell(2, 1).inputValue(), 'New value')
  for (const n of [1, 2]) {
    await click('Start over')
    await upload([await fixture('extra.pdf', n)])
    if (n === 1) await ready()
  }
  await left(0)
  await p.locator('.resultLock .btn').click()
  await role('button', 'Pay $1.00').waitFor()
  await click('Back to preview')
  await p.locator('.resultLock .btn').waitFor()
  assert.equal(checks.length, 5)
  assert.equal(checks[3], checks[4])
  assert.deepEqual(errors, [])
  console.log(
    'PASS sheet selection, row exclusions, local OCR, paywall retention and request privacy',
  )
} catch (e) {
  console.log(
    await browser
      .contexts()[0]
      ?.pages()[0]
      ?.locator('main')
      .innerText()
      .then((s) => s.slice(0, 950)),
  )
  throw e
} finally {
  await browser.close()
}
