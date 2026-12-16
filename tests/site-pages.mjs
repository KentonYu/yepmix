// Exercise the public production build, including navigation without JavaScript.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { offers } from '../src/offers.ts'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  proxy: process.env.YM_PROXY ? { server: process.env.YM_PROXY } : undefined,
})
try {
  const page = await browser.newPage({ javaScriptEnabled: false })
  for (const locale of ['', '/fr', '/es', '/de', '/ja']) {
    for (const path of [
      '/',
      '/pricing',
      '/terms',
      '/refunds',
      '/privacy',
      '/contact',
      '/help',
      '/split-csv-by-column',
    ]) {
      const prefix = base + locale
      const url = path === '/' && locale ? prefix : prefix + path
      const response = await page.goto(url)
      assert.equal(response.status(), 200, url)
      assert.equal(await page.locator('footer a[href="mailto:support@yepmix.com"]').count(), 1, url)
      for (const link of ['/pricing', '/terms', '/privacy', '/refunds', '/contact', '/help']) {
        assert.equal(
          await page.locator('footer a[href="' + locale + link + '"]').count(),
          1,
          url + link,
        )
      }
      const main = page.locator('main')
      const content = await main.innerText()
      if (path === '/pricing') {
        assert.deepEqual(
          await page
            .locator('.tierPrice')
            .evaluateAll((nodes) => nodes.map((n) => n.firstChild.textContent)),
          ['$0', '$1.00', '$2.99', '$5.99'],
        )
        for (const { slug, limit } of Object.values(offers)) {
          const row = page.locator('.planLimits a[href="' + locale + '/' + slug + '"]')
          assert.ok((await row.innerText()).includes(String(limit)))
        }
        assert.equal(await main.locator('button,form').count(), 0)
        if (!locale) assert.match(content, /Start free/)
        assert.equal(await main.locator('a[href="' + locale + '/help#pro"]').count(), 1)
      }
      assert.doesNotMatch(
        content,
        /\$[136]\.99|not available yet|preview-only|[Tt]est checkout|4111 1111|No real charges/,
      )
      if (path === '/help') assert.equal(await main.locator('#pro').count(), 1)
      if (path === '/terms' || path === '/refunds')
        assert.equal(await main.locator('a[href="https://creem.io/portal/login"]').count(), 1)
      if (['/privacy', '/contact', '/terms', '/refunds', '/help'].includes(path))
        assert.ok(content.includes('support@yepmix.com'))
      if (
        process.env.YM_SHOTS &&
        (path === '/pricing' || path === '/contact') &&
        (!locale || locale === '/de')
      ) {
        await page.setViewportSize({ width: locale ? 360 : 1350, height: 850 })
        await page.screenshot({
          path: '/workspace/scratch/' + (locale.slice(1) || 'en') + path.slice(1) + '.png',
          fullPage: true,
        })
      }
    }
  }
  console.log(
    'PASS five languages, public pricing, allowances, policy links and mailto without JavaScript',
  )
} finally {
  await browser.close()
}
