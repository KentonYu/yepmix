import { chromium } from 'playwright'
import { read, utils } from '@e965/xlsx'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { toolFor } from '../src/offers.ts'
import { label } from '../src/batch.ts'
const cases = JSON.parse(readFileSync('tests/jobCases.json'))
const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const live = base.startsWith('https:')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  proxy: live && process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
})
async function check(slug) {
  const { expected } = cases[slug]
  const job = (await import('../src/jobs/' + slug + '.ts')).default
  const p = await browser.newPage()
  p.setDefaultTimeout(live ? 18000 : 7000)
  const errors = [],
    requests = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  p.on('request', (r) => {
    const u = new URL(r.url())
    if (['data:', 'blob:'].includes(u.protocol)) return
    if (u.origin !== base) errors.push(u.origin)
    if (r.method() === 'GET') return
    if (
      !/^\/api\/payments\/(access|status)$/.test(u.pathname) ||
      Object.keys(r.postDataJSON()).sort().join() !== 'batch,plan,tool'
    )
      errors.push(u.pathname)
    else requests.push(r.postDataJSON())
  })
  const meter = (n) =>
    p
      .locator('.exportMeter strong')
      .filter({ hasText: n + ' / 3' })
      .waitFor()
  const preview = async () => {
    await p.locator('.reports fieldset .btn').click()
    await p.locator('.redError,.reportScroll').first().waitFor()
    assert.deepEqual(await p.locator('.redError').allTextContents(), [])
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), slug)
  }
  async function verify() {
    const [dl] = await Promise.all([
      p.waitForEvent('download'),
      p.locator('.reportAnchor .btn').click(),
    ])
    const b = read(readFileSync(await dl.path()))
    assert.equal(b.SheetNames.length, await p.locator('.reportTabs button').count())
    const sheet = b.Sheets[b.SheetNames[0]]
    assert.deepEqual(utils.sheet_to_json(sheet, { header: 1, defval: '' })[1], expected, slug)
  }
  try {
    for (const lang of (process.env.BATCH_LANGS || 'zh en de es fr ja').split(' ')) {
      await p.setViewportSize({ width: lang === 'en' ? 1280 : 340, height: 850 })
      const response = await p.goto(base + (lang === 'en' ? '' : '/' + lang) + '/' + slug)
      assert.equal(response.status(), 200)
      await p.locator('#root[data-ready]').waitFor()
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      await p.locator('.drop .link').click()
      await preview()
      await verify()
      await meter(3)
    }
    assert.equal(requests.length, 0)
    await p.locator('.reports .link').first().click()
    const csv = [job.fields.map(label), ...job.sample]
      .map((row) =>
        [...row]
          .reverse()
          .map((s) => '"' + s.replaceAll('"', '""') + '"')
          .join(','),
      )
      .join('\r\n')
    await p
      .locator('input[type=file]')
      .setInputFiles({ name: 'orders.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await preview()
    await meter(2)
    await verify()
    await meter(2)
    await verify()
    await meter(2)
    assert.deepEqual(
      requests.map((r) => r.tool),
      [toolFor(slug)],
    )
    assert.deepEqual(errors, [])
    console.log('PASS', slug, 'sample, remapped CSV, workbook, allowance, privacy')
  } catch (e) {
    console.error(slug, errors.slice(-5))
    throw e
  } finally {
    await p.close()
  }
}
try {
  const targets = process.argv.slice(2)
  for (const slug of targets.length ? targets : Object.keys(cases)) await check(slug)
} finally {
  await browser.close()
}
