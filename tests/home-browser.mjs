import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as XLSX from '@e965/xlsx'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  proxy:
    base.startsWith('https:') && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
})
try {
  const errors = []
  const page = await browser.newPage()
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  for (const lang of ['zh', 'en', 'de', 'fr', 'es', 'ja']) {
    const prefix = lang === 'en' ? '' : '/' + lang
    const label = (key) =>
      lang === 'en' ? key : JSON.parse(readFileSync('src/locales/' + lang + '.json')).messages[key]
    await page.goto(base + (prefix || '/'))
    await page.locator('#root[data-ready]').waitFor()
    assert.equal(await page.locator('h1 em').innerText(), label('No uploads.'))
    assert.equal(await page.locator('.featuredTool').count(), 6)
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.toolIcon use')].every((i) => i.getBBox().width > 0),
    )
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 920 })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        lang + width,
      )
      if (process.env.HOME_SHOTS && [1440, 390].includes(width))
        await page.screenshot({ path: process.env.HOME_SHOTS + '/' + lang + '-' + width + '.png' })
    }
    await page.setViewportSize({ width: 1366, height: 900 })
    const intro = page.locator('.homeIntro')
    await page.getByRole('searchbox').fill('pdf')
    await intro.waitFor({ state: 'hidden' })
    await page.keyboard.press('Escape')
    await intro.waitFor()
    const star = page.locator('.featuredTool .star').first()
    await star.click()
    assert.equal(
      await page.locator('[data-tool=pdf-to-excel] .star').getAttribute('aria-pressed'),
      'true',
    )
    await star.click()
    await page.locator('.homeActions .btn').click()
    await intro.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('h1').innerText(), label('All tools'))
    await page.locator('aside [href="#home"]').click()
    await page.locator('.homeActions a[href$="#sample"]').click()
    await page.waitForURL(base + prefix + '/pdf-to-excel#sample')
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: label('Download Excel'), exact: true }).click(),
    ])
    const book = XLSX.read(readFileSync(await file.path()))
    assert.ok(book.SheetNames.length && book.Sheets[book.SheetNames[0]]['!ref'])
    console.log(lang, 'home, icons, navigation, sample Excel PASS')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
