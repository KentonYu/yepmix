import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  ...(base.startsWith('https:') && process.env.HTTPS_PROXY
    ? { proxy: { server: process.env.HTTPS_PROXY } }
    : {}),
})
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(20000)
  const errors = [],
    post = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 155))
  })
  p.on('request', (r) => {
    if (r.url().startsWith('blob:') || r.url().startsWith('data:')) return
    assert.equal(new URL(r.url()).origin, base)
    if (r.method() !== 'GET') {
      assert.equal(r.url(), base + '/api/payments/access')
      const body = r.postDataJSON()
      assert.deepEqual(Object.keys(body).sort(), ['batch', 'plan', 'tool'])
      assert.equal(body.tool, 'faces')
      post.push(body)
    }
  })
  const button = (name) => p.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name) => button(name).click()
  const download = async (label) => {
    const [d] = await Promise.all([p.waitForEvent('download'), click(label)])
    return readFile(await d.path())
  }
  await p.goto(base + '/face-redactor', { waitUntil: 'networkidle' })
  await click('Try a sample')
  await click('Find faces')
  await button('Cover all (1)').waitFor()
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Black')
  await click('Cover all (1)')
  await click('Review export')
  const png = await download('Download PNG')
  assert.deepEqual(
    await p.evaluate(async (encoded) => {
      const bitmap = await createImageBitmap(
        new Blob([Uint8Array.from(atob(encoded), (v) => v.charCodeAt(0))]),
      )
      const el = document.createElement('canvas')
      el.width = bitmap.width
      el.height = bitmap.height
      const ctx = el.getContext('2d')
      ctx.drawImage(bitmap, 0, 0)
      return [...ctx.getImageData(222, 112, 1, 1).data]
    }, png.toString('base64')),
    [0, 0, 0, 255],
  )
  assert.equal(post.length, 0)
  await p.reload({ waitUntil: 'networkidle' })
  const buffer = await readFile('src/media/astronaut.png')
  await p
    .locator('input[type=file]')
    .setInputFiles(
      ['one', 'two'].map((name) => ({ name: name + '.png', mimeType: 'image/png', buffer })),
    )
  await click('Find faces in all images')
  await click('Cover all (2)')
  await click('Review export')
  const zip = unzipSync(await download('Download ZIP'))
  assert.equal(Object.keys(zip).length, 2)
  await download('Download ZIP')
  assert.equal(post.length, 1)
  assert.deepEqual(errors, [])
  console.log(
    'PASS local face detection, masked pixels, free demo, two photos, one shared batch and repeat ZIP',
  )
} finally {
  await browser.close()
}
