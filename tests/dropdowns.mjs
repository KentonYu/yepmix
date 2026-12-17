import { toolSlugs } from '../src/offers.ts'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  proxy: process.env.YM_PROXY ? { server: process.env.YM_PROXY } : undefined,
})
const errors = []
async function open(page, path) {
  const response = await page.goto(base + path, { waitUntil: 'networkidle' })
  assert.equal(response.status(), 200)
  assert.equal(await page.locator('select').count(), 0)
}
async function noOutline(element) {
  assert.equal(await element.evaluate((el) => getComputedStyle(el).outlineStyle), 'none')
}
async function checkMenu(page) {
  const list = page.getByRole('listbox')
  await list.waitFor()
  const { x, y, width, height } = await list.boundingBox()
  const view = page.viewportSize()
  assert.ok(x >= 0 && y >= 0 && x + width <= view.width + 1 && y + height <= view.height + 1)
  assert.equal(await list.locator('[aria-selected=true] svg').count(), 1)
}
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 320, height: 640 } : { width: 1280, height: 800 },
      isMobile: touch,
      hasTouch: touch,
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(10000)
    const press = (el) => (touch ? el.tap() : el.click())
    const combo = (name) => page.getByRole('combobox', { name, exact: true })
    const option = (name) => page.getByRole('option', { name, exact: true })
    const list = page.getByRole('listbox')
    const language = combo('Language')
    await open(page, '/')
    const search = page.getByRole('searchbox', { name: 'Search tools' })
    const searchBox = page.locator('.toolSearch')
    await press(search)
    assert.equal(
      await searchBox.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(255, 255, 255)',
    )
    assert.deepEqual(
      await search.evaluate((el) => {
        const style = getComputedStyle(el)
        return [style.appearance, style.backgroundColor, style.boxShadow]
      }),
      ['none', 'rgba(0, 0, 0, 0)', 'none'],
    )
    await noOutline(search)
    await noOutline(searchBox)
    await search.fill('merge csv')
    await press(page.getByRole('button', { name: 'Clear search' }))
    assert.equal(await search.inputValue(), '')
    assert.equal(await page.locator('.card').count(), Object.keys(toolSlugs).length)
    await press(language)
    await checkMenu(page)
    await noOutline(language)
    assert.equal(await list.getByRole('option').count(), 6)
    if (process.env.YM_SHOTS) {
      await page.screenshot({ path: '/tmp/ym-menu-' + (touch ? 'phone' : 'desktop') + '.png' })
    }
    // The popup can cover the center of the heading on narrow screens.
    if (touch) await page.locator('h1').tap({ position: { x: 6, y: 8 } })
    else await press(page.locator('h1'))
    await list.waitFor({ state: 'hidden' })
    if (!touch) {
      const card = page.locator('.card a').first()
      await card.hover()
      await noOutline(card)
      await language.click()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Escape')
      await list.waitFor({ state: 'hidden' })
      assert.equal(await language.innerText(), 'English')
      assert.ok(await language.evaluate((el) => el === document.activeElement))
      await page.keyboard.press('Tab')
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.activeElement).outlineColor),
        'rgb(85, 91, 99)',
      )
    }
    await open(page, '/margin-calculator#example')
    const currency = combo('Currency')
    await press(currency)
    await checkMenu(page)
    await noOutline(currency)
    if (!touch) {
      await page.keyboard.press('End')
      assert.ok(
        await option('MXN').evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <= el.parentElement.getBoundingClientRect().bottom,
        ),
      )
      await page.keyboard.press('Enter')
      assert.equal(await currency.innerText(), 'MXN')
      await currency.press('e')
      await page.keyboard.press('Enter')
    } else {
      await press(option('EUR'))
    }
    assert.equal(await currency.innerText(), 'EUR')
    await list.waitFor({ state: 'hidden' })
    await press(language)
    await press(option('日本語'))
    await page.waitForURL(base + '/ja/margin-calculator#example')
    await open(page, '/image-redactor')
    await press(page.getByRole('button', { name: 'Try a sample', exact: true }))
    for (const [name, value] of [
      ['Text language', '简体中文'],
      ['Detection mode', 'All text'],
    ]) {
      const el = combo(name)
      await press(el)
      await checkMenu(page)
      await press(option(value))
      assert.equal(await el.innerText(), value)
    }
    // A long, unbroken header and a control near the bottom of a narrow screen.
    if (touch) {
      await open(page, '/split-csv-by-column')
      const header = 'Region'.repeat(15)
      await page.locator('input[type=file]').setInputFiles({
        name: 'sample.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('ID,' + header + ',Store,City,State,Country,Code\n1,A,B,C,D,E,F'),
      })
      const column = combo('Split by column')
      await column.waitFor()
      await page.setViewportSize({ width: 320, height: 400 })
      await column.evaluate((el) => el.scrollIntoView({ block: 'end' }))
      await press(column)
      await checkMenu(page)
      const box = await list.boundingBox()
      assert.ok(box.y + box.height < (await column.boundingBox()).y)
      assert.ok(await list.evaluate((el) => el.scrollWidth <= el.clientWidth))
      await press(option(header))
      assert.equal(await column.innerText(), header)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      const download = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Prepare ZIP' }).click()
      await page.getByRole('button', { name: 'Download ZIP' }).click()
      assert.equal(await (await download).failure(), null)
    }
    await page.close()
    console.log('PASS dropdowns', touch ? 'touch' : 'desktop + keyboard')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
