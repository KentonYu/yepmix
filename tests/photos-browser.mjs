import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const url = base + '/bulk-product-photo-editor'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(live && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
})
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 940 } })
  p.setDefaultTimeout(live ? 35000 : 12000)
  const errors = [],
    checks = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150))
  })
  p.on('request', (r) => {
    if (/^(blob:|data:)/.test(r.url())) return
    const u = new URL(r.url())
    if (u.origin !== base) errors.push('external request')
    if (r.method() === 'GET') return
    if (!['/api/payments/access', '/api/payments/status'].includes(u.pathname))
      return errors.push(u.pathname)
    const body = r.postDataJSON()
    if (
      Object.keys(body).sort().join() !== 'batch,plan,tool' ||
      body.tool !== 'photos' ||
      !/^[0-9a-f-]{36}$/.test(body.batch)
    )
      errors.push('unexpected access data')
    if (u.pathname.endsWith('/access')) checks.push(body.batch)
  })
  const role = (kind, name) => p.getByRole(kind, { name, exact: typeof name === 'string' })
  const click = (name) => role('button', name).click()
  const choose = async (label, opt) => {
    await role('combobox', label).click()
    await role('option', opt).click()
  }
  const fill = (label, value) => p.getByLabel(label, { exact: true }).fill(String(value))
  const remaining = (n) =>
    p
      .locator('.exportMeter strong')
      .filter({ hasText: n + ' / 3' })
      .waitFor()
  const ready = async () => {
    await p.locator('.photoStage img').waitFor()
    await p.locator('.photoStage img').evaluate((img) => img.decode())
  }
  const shot = async (name) => {
    if (process.env.YM_SHOTS)
      await p.screenshot({ path: process.env.YM_SHOTS + '/' + name + '.png', fullPage: true })
  }
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const download = async (name) => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(name)])
    return { name: d.suggestedFilename(), data: await readFile(await d.path()) }
  }
  const pixel = async (bytes) =>
    p.evaluate(async (data) => {
      const source = await createImageBitmap(
        new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]),
      )
      const c = document.createElement('canvas')
      c.width = source.width
      c.height = source.height
      const ctx = c.getContext('2d')
      ctx.drawImage(source, 0, 0)
      return {
        width: c.width,
        height: c.height,
        corner: Array.from(ctx.getImageData(2, 2, 1, 1).data),
        center: Array.from(ctx.getImageData(c.width / 2, c.height / 2, 1, 1).data),
      }
    }, Buffer.from(bytes).toString('base64'))
  await p.goto(url, { waitUntil: 'networkidle' })
  await remaining(3)
  await shot('photo-start')
  await click('Try a sample')
  await ready()
  await click(/Portrait.*1080/)
  await ready()
  await click('Crop to fill')
  await ready()
  await shot('photo-editor')
  const sample = unzipSync((await download('Download ZIP')).data)
  assert.deepEqual(Object.keys(sample).sort(), [
    '1080x1350/cedar.jpg',
    '1080x1350/neroli.jpg',
    '2048x2048/cedar.jpg',
    '2048x2048/neroli.jpg',
  ])
  assert.equal((await pixel(sample['1080x1350/cedar.jpg'])).height, 1350)
  await remaining(3)
  assert.equal(checks.length, 0)
  console.log('PASS two free sample photos in two output sizes')
  await click(/Square.*2048/)
  await fill('Max KB per image', 1)
  await p.getByRole('alert').filter({ hasText: 'Size limit too low' }).waitFor()
  assert.ok(await role('button', 'Download ZIP').isDisabled())
  await fill('Max KB per image', 35)
  await ready()
  const limited = unzipSync((await download('Download ZIP')).data)
  assert.ok(limited['cedar.jpg'].length <= 35000)
  assert.ok(limited['neroli.jpg'].length <= 35000)
  assert.ok(sample['1080x1350/cedar.jpg'].length > 35000)
  await choose('Format', 'WebP')
  await fill('Max KB per image', '')
  await ready()
  const webp = unzipSync((await download('Download ZIP')).data)
  assert.equal(Buffer.from(webp['cedar.webp']).toString('ascii', 8, 12), 'WEBP')
  assert.equal(checks.length, 0)
  console.log('PASS real JPEG size cap, impossible limit, WebP bytes and no sample debit')
  const file = async (name, colour) => {
    const b64 = await p.evaluate((value) => {
      const c = document.createElement('canvas')
      c.width = 480
      c.height = 240
      const ctx = c.getContext('2d')
      ctx.fillStyle = value
      ctx.fillRect(0, 0, 480, 240)
      if (value === 'red') {
        ctx.fillStyle = 'blue'
        ctx.fillRect(240, 0, 240, 240)
      }
      return c.toDataURL().split(',')[1]
    }, colour)
    return { name, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }
  }
  const add = (xs) => p.locator('input[multiple]').setInputFiles(xs)
  const first = await file('product.png', 'red'),
    second = await file('PRODUCT.png', 'green')
  await add([first, second])
  await p.getByText('product.png', { exact: true }).first().waitFor()
  await ready()
  assert.equal(await role('combobox', 'Format').innerText(), 'WebP')
  await click('Reset')
  await click(/Custom size/)
  await click(/Square.*2048/)
  await fill('Width (px)', 200)
  await fill('Height (px)', 200)
  await choose('Format', 'PNG')
  await choose('Background', 'Transparent')
  await ready()
  const pair = unzipSync((await download('Download ZIP')).data)
  assert.deepEqual(Object.keys(pair).sort(), ['PRODUCT-2.png', 'product.png'])
  const a = await pixel(pair['product.png'])
  assert.equal(a.width, 200)
  assert.equal(a.corner[3], 0)
  await remaining(2)
  await download('Download ZIP')
  await remaining(2)
  assert.equal(checks.length, 1)
  console.log('PASS filename collisions, transparent padding, one debit, repeat free')
  await click('Next image')
  await click('Remove image')
  await click('Crop to fill')
  await fill('Crop position for this photo', 100)
  await ready()
  const crop = await download('Download PNG')
  assert.equal(crop.name, 'product.png')
  assert.deepEqual((await pixel(crop.data)).center, [0, 0, 255, 255])
  await remaining(1)
  await p.locator('summary').filter({ hasText: 'Watermark' }).click()
  await choose('Watermark type', 'Logo')
  await p.getByLabel('Logo', { exact: true }).setInputFiles(await file('brand.png', 'lime'))
  await choose('Position', 'Center')
  await fill('Opacity', 100)
  await p.locator('summary').filter({ hasText: 'Rename files' }).click()
  await fill('Filename prefix', 'SKU')
  await ready()
  const logo = await download('Download PNG')
  assert.equal(logo.name, 'SKU-001.png')
  assert.deepEqual((await pixel(logo.data)).center, [0, 255, 0, 255])
  await remaining(0)
  await choose('Watermark type', 'Text')
  await fill('Watermark text', 'ORIGINAL')
  await choose('Format', 'WebP')
  await ready()
  await shot('photo-mark')
  await click('Download WebP')
  await role('button', 'Pay $1.00').waitFor()
  await click('Back to preview')
  assert.equal(await p.getByLabel('Watermark text', { exact: true }).inputValue(), 'ORIGINAL')
  assert.equal(checks.length, 4)
  console.log('PASS crop, logo pixels, numbering, text preview and fourth-export paywall')
  for (const w of [320, 390, 768, 1366]) {
    await p.setViewportSize({ width: w, height: 860 })
    await fit()
    if (w === 390) await shot('photo-phone')
  }
  await click('Clear all')
  await add([{ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('not an image') }])
  await p.getByRole('alert').filter({ hasText: 'invalid.png' }).waitFor()
  assert.equal(checks.length, 4)
  assert.deepEqual(errors, [])
  if (!live) {
    await p.goto(url, { waitUntil: 'networkidle' })
    const hundred = Array.from({ length: 100 }, (_, i) => ({
      ...first,
      name: 'item-' + i + '.png',
    }))
    await add([...hundred, first])
    await p.getByRole('alert').filter({ hasText: '100 images' }).waitFor()
    await add(hundred)
    await ready()
    await click(/Custom size/)
    await click(/Square.*2048/)
    await fill('Width (px)', 96)
    await fill('Height (px)', 96)
    await ready()
    await click('Download ZIP')
    await role('button', 'Pay $1.00').waitFor()
    await click('Back to preview')
    assert.equal(checks.length, 5)
    console.log('PASS 101 images rejected, 100 converted with one access check')
  }
  assert.deepEqual(errors, [])
  console.log('PASS mobile editor, invalid files and request privacy')
} finally {
  await browser.close()
}
