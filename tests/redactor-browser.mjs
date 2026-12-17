// Generated fixtures only. Run against the built site with the actual Worker CSP.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(process.env.YM_PROXY ? { proxy: { server: process.env.YM_PROXY } } : {}),
})
try {
  const context = await browser.newContext({ viewport: { width: 1220, height: 940 } })
  const page = await context.newPage()
  const errors = [],
    requests = []
  page.setDefaultTimeout(25000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  context.on('request', (r) => {
    if (r.method() === 'POST' && r.url() === base + '/api/payments/access') {
      const data = r.postDataJSON()
      assert.deepEqual(Object.keys(data).sort(), ['batch', 'plan', 'tool'])
      assert.match(data.batch, /^[a-f0-9-]{36}$/)
      assert.equal(data.tool, 'redact')
      return
    }
    if (!r.url().startsWith('blob:')) requests.push([r.method(), r.url()])
  })
  const go = async (path = '') => {
    const response = await page.goto(base + path + '/image-redactor')
    assert.equal(response.status(), 200)
    // The translated HTML can arrive before the locale module and click handlers.
    await page.waitForFunction(() => {
      const sample = document.querySelector('.redactExample canvas')
      return sample && sample.getContext('2d').getImageData(0, 0, 1, 1).data[3] === 255
    })
  }
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const preview = page.locator('.redViewport canvas')
  const setImages = (files) => page.locator('input[type=file]').setInputFiles(files)
  async function drag(x, y, u, v) {
    await preview.scrollIntoViewIfNeeded()
    const r = await preview.boundingBox()
    await page.mouse.move(r.x + r.width * x, r.y + r.height * y)
    await page.mouse.down()
    await page.mouse.move(r.x + r.width * u, r.y + r.height * v, { steps: 5 })
    await page.mouse.up()
  }
  async function download(label) {
    const [d] = await Promise.all([page.waitForEvent('download'), click(label)])
    assert.ok(d.suggestedFilename().startsWith('yepmix-redacted.'))
    return readFile(await d.path())
  }
  async function readPNG(bytes, points) {
    const b = Buffer.from(bytes)
    assert.equal(b.readUInt32BE(0), 0x89504e47)
    assert.ok(!b.includes('private-marker'))
    let offset = 8
    while (offset < b.length) {
      const tag = b.toString('ascii', offset + 4, offset + 8)
      assert.ok(['IHDR', 'IDAT', 'IEND'].includes(tag), tag)
      offset += 12 + b.readUInt32BE(offset)
    }
    assert.equal(offset, b.length)
    return page.evaluate(
      async ({ data, points }) => {
        const image = await createImageBitmap(
          new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))]),
        )
        const c = document.createElement('canvas')
        c.width = image.width
        c.height = image.height
        const ctx = c.getContext('2d')
        ctx.drawImage(image, 0, 0)
        const pixels = points.map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data])
        const live = document.querySelector('.redViewport canvas')
        const same =
          live.width === c.width && live.height === c.height && live.toDataURL() === c.toDataURL()
        return { w: c.width, h: c.height, pixels, same }
      },
      { data: b.toString('base64'), points },
    )
  }
  await go()
  assert.equal(await page.locator('.checkout,.sandboxNotice').count(), 0)
  await click('Try a sample')
  await button('Scan image').waitFor()
  assert.ok(!requests.some(([, u]) => u.includes('/ocr/')))
  await click('Scan image')
  await click('Cover all (2)')
  await click('Review export')
  await click('Scan image')
  await page.getByText(/No matches on this image/).waitFor()
  const checked = await readPNG(await download('Download PNG'), [
    [370, 316],
    [380, 385],
  ])
  assert.equal(checked.w, 1040)
  assert.equal(checked.h, 550)
  assert.equal(checked.same, true, 'export must equal preview')
  assert.ok(checked.pixels.every((p) => p[3] === 255 && p[0] < 200))
  console.log('PASS real OCR found both private lines, re-scan cleared and preview matches PNG')
  await click('Edit')
  await click('Undo')
  await click('Redo')
  await click('Black')
  await drag(0.56, 0.5, 0.32, 0.395)
  await click('Review export')
  const black = await readPNG(await download('Download PNG'), [[410, 243]])
  assert.deepEqual(black.pixels[0], [0, 0, 0, 255])
  await click('Edit')
  await click('Remove image')
  const images = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 640
    c.height = 360
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#ff0080'
    ctx.fillRect(0, 0, 640, 360)
    ctx.fillStyle = '#fff'
    ctx.font = '32px Arial'
    ctx.fillText('private-marker', 140, 180)
    return ['png', 'jpeg', 'webp'].map((ext) => c.toDataURL('image/' + ext).split(',')[1])
  })
  const files = images.map((data, i) => {
    const ext = ['png', 'jpeg', 'webp'][i]
    let buffer = Buffer.from(data, 'base64')
    if (i === 1) {
      const marker = Buffer.from('Exif\0\0private-marker')
      buffer = Buffer.concat([
        buffer.subarray(0, 2),
        Buffer.from([255, 225, 0, marker.length + 2]),
        marker,
        buffer.subarray(2),
      ])
    }
    return { name: 'private-marker.' + ext, mimeType: 'image/' + ext, buffer }
  })
  await setImages([{ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') }])
  await page.getByRole('alert').waitFor()
  await setImages(files)
  await click('Mosaic')
  await drag(0.12, 0.32, 0.79, 0.69)
  assert.equal(await button('Review export').isDisabled(), true)
  await click('Next image')
  await click('Stripes')
  await drag(0.12, 0.32, 0.79, 0.69)
  await click('Next image')
  await click('Black')
  await click('Brush')
  await drag(0.15, 0.46, 0.76, 0.46)
  await click('Review export')
  const zip = unzipSync(await download('Download ZIP'))
  assert.deepEqual(Object.keys(zip), ['redacted-1.png', 'redacted-2.png', 'redacted-3.png'])
  for (const [name, bytes] of Object.entries(zip)) {
    const result = await readPNG(bytes, [
      [246, 165],
      [30, 30],
    ])
    assert.equal(result.w, 640)
    assert.equal(result.h, 360)
    assert.ok(result.pixels[0][0] < 200 && result.pixels[1][0] > 240, name)
    if (name === 'redacted-3.png') assert.deepEqual(result.pixels[0], [0, 0, 0, 255])
  }
  console.log(
    'PASS rectangle, brush, undo, redo, PNG/JPEG/WebP, opaque replacement, metadata and ZIP',
  )
  await click('Edit')
  await click('Start over')
  await setImages([files[0]])
  await button('Scan image').waitFor()
  await page.setViewportSize({ width: 375, height: 850 })
  await click('Zoom in')
  await click('Pan')
  await drag(0.5, 0.5, 0.3, 0.5)
  assert.ok(await page.locator('.redViewport').evaluate((el) => el.scrollLeft > 0))
  await click('Rectangle')
  await click('Fit')
  await click('Black')
  await drag(0.06, 0.1, 0.9, 0.89)
  await click('Review export')
  assert.equal((await readPNG(await download('Download PNG'), [[250, 150]])).same, true)
  for (const lang of ['de', 'es', 'fr', 'ja']) {
    await go('/' + lang)
    await page.locator('.drop .link').click()
    await preview.waitFor()
    for (const width of [320, 375, 768]) {
      await page.setViewportSize({ width, height: 850 })
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.querySelector('.redactor').scrollWidth <=
              document.querySelector('.redactor').clientWidth + 1,
        ),
        lang + ' ' + width,
      )
    }
  }
  assert.deepEqual(errors, [])
  for (const [method, url] of requests) {
    assert.equal(method, 'GET')
    assert.equal(new URL(url).origin, base)
    assert.ok(!url.includes('private-marker') && !url.includes('/api/') && !url.includes('?'))
  }
  console.log('PASS zoom, narrow layouts, five locales and local-only requests')
} finally {
  await browser.close()
}
