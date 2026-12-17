// Keep tool controls unavailable while their client module is still in flight.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
try {
  for (const path of ['/pdf-to-excel', '/csv-editor', '/ja/invoice-quote-generator', '/zh/invoice-quote-generator']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(10000)
    const gate = Promise.withResolvers()
    await page.route('**/assets/framework-*.js', async (route) => {
      await gate.promise
      await route.continue()
    })
    const done = page.goto(base + path)
    try {
      const meter = page.locator('.exportMeter')
      await meter.waitFor()
      await page.evaluate(() => document.fonts.ready)
      const before = await meter.boundingBox()
      const button = page.locator('main button').first()
      assert.equal(await button.evaluate((el) => getComputedStyle(el).pointerEvents), 'none')
      assert.notEqual(
        await meter.locator('a').evaluate((el) => getComputedStyle(el).pointerEvents),
        'none',
      )
      gate.resolve()
      await done
      await page.locator('.exportMeter strong').filter({ hasText: ' / 3' }).waitFor()
      assert.equal((await meter.boundingBox()).height, before.height, path)
      assert.notEqual(await button.evaluate((el) => getComputedStyle(el).pointerEvents), 'none')
      if (path.endsWith('/invoice-quote-generator')) {
        const { messages } = JSON.parse(readFileSync('src/locales/' + path.split('/')[1] + '.json'))
        await page.getByRole('button', { name: messages['Try a sample'] }).click()
        await page.locator('.stampPaper img').waitFor()
      }
    } finally {
      gate.resolve()
      await page.close()
    }
  }
  console.log('PASS slow JS, links, controls, mobile allowance height and Japanese and Chinese invoice samples')
} finally {
  await browser.close()
}
