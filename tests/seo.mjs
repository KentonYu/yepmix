// Run after npm run build. Inspect the HTML a crawler receives before hydration.
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { parseDocument, DomUtils } from 'htmlparser2'
import { cents, toolSlugs } from '../src/offers.ts'

const read = (file) => readFileSync('dist/' + file, 'utf8')
const origin = 'https://yepmix.com'
const languages = ['en', 'de', 'fr', 'es', 'ja', 'zh']
// Payment return routes must run the Worker before static asset handling.
const routes = JSON.parse(readFileSync('wrangler.jsonc', 'utf8')).assets.run_worker_first
for (const lang of languages) {
  const pattern = (lang === 'en' ? '' : '/' + lang) + '/checkout/*'
  assert.ok(routes.includes(pattern), 'Missing production route ' + pattern)
}
const catalog = Object.values(toolSlugs)
const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
const directory = read('llms.txt')
const titles = new Set(),
  descriptions = new Set()
const address = (lang, path) =>
  origin + (lang === 'en' ? path : '/' + lang + (path === '/' ? '' : path))
assert.equal(new Set(urls).size, urls.length)
assert.ok(read('robots.txt').includes('Sitemap: ' + origin + '/sitemap.xml'))
assert.match(read('404.html'), /name="robots" content="noindex"/)
for (const slug of catalog) assert.ok(directory.includes('](' + origin + '/' + slug + ')'), slug)
for (const [, url] of directory.matchAll(/\]\((.*?)\)/g)) assert.ok(urls.includes(url), url)
const homeScripts = new Map()
for (const lang of languages)
  for (const path of [
    '/',
    '/help',
    '/pricing',
    '/contact',
    '/privacy',
    '/refunds',
    '/terms',
    ...catalog.map((s) => '/' + s),
  ]) {
    const url = address(lang, path)
    assert.ok(urls.includes(url), url)
    const html = read((new URL(url).pathname.slice(1) || 'index') + '.html')
    const doc = parseDocument(html)
    const elements = (name) => DomUtils.getElementsByTagName(name, doc)
    const links = elements('link').map((e) => e.attribs)
    const meta = (key) =>
      elements('meta').find((e) => (e.attribs.name || e.attribs.property) === key)?.attribs.content
    assert.equal(elements('html')[0].attribs.lang, lang, url)
    assert.equal(elements('h1').length, 1, url)
    assert.equal(meta('robots'), undefined, url)
    const title = DomUtils.textContent(elements('title')[0])
    const description = meta('description')
    assert.ok(title && description && description.length <= 160, url)
    titles.add(title)
    descriptions.add(description)
    assert.equal(meta('og:title'), title, url)
    assert.equal(meta('og:url'), url, url)
    assert.equal(meta('og:description'), description, url)
    assert.equal(meta('og:image'), origin + '/site-card.png')
    assert.deepEqual(
      links.filter((l) => l.rel === 'canonical').map((l) => l.href),
      [url],
    )
    for (const code of [...languages, 'x-default']) {
      assert.deepEqual(
        links.filter((l) => l.hreflang === code && l.rel === 'alternate').map((l) => l.href),
        [address(code === 'x-default' ? 'en' : code, path)],
      )
    }
    const graph = JSON.parse(
      DomUtils.textContent(
        elements('script').find((e) => e.attribs.type === 'application/ld+json'),
      ),
    )['@graph']
    const entity = (type) => graph.find((e) => e['@type'] === type)
    const body = DomUtils.textContent(elements('body')[0])
    const assets = [
      ...links.map((l) => l.href),
      ...elements('script').map((s) => s.attribs.src),
    ].filter((x) => x?.startsWith('/assets/'))
    assert.equal(assets.length, new Set(assets).size, url)
    for (const file of assets) assert.ok(statSync('dist' + file).size > 0, file)
    assert.ok(!assets.some((f) => f.includes('.worker-')), url)
    const scripts = assets.filter((f) => f.endsWith('.js'))
    if (path === '/') {
      homeScripts.set(lang, new Set(scripts))
      const list = entity('ItemList')
      assert.equal(list.numberOfItems, catalog.length)
      assert.deepEqual(
        new Set(list.itemListElement.map((i) => i.url)),
        new Set(catalog.map((s) => address(lang, '/' + s))),
      )
      const js = scripts.reduce((n, f) => n + statSync('dist' + f).size, 0)
      assert.ok(js < (lang === 'en' ? 420000 : 600000), url + ' initial JS ' + js)
      assert.ok(Buffer.byteLength(html) < 70000, url)
    } else if (catalog.includes(path.slice(1))) {
      const extra = scripts
        .filter((f) => !homeScripts.get(lang).has(f))
        .reduce((n, f) => n + statSync('dist' + f).size, 0)
      const budget = Object.hasOwn(JSON.parse(readFileSync('tests/jobCases.json','utf8')),path.slice(1)) ? 60000 :
        path === '/invoice-reconciliation'
          ? 25000
          : [
                '/inventory-reorder-calculator',
                '/abc-inventory-analysis',
                '/accounts-receivable-aging',
                '/bank-transaction-categorizer',
                '/duplicate-payment-finder',
                '/merge-organize-pdf',
                '/compress-scanned-pdf',
                '/images-to-pdf',
                '/pdf-to-images',
                '/compare-pdf-files',
                '/pdf-to-text-ocr',
              ].includes(path)
            ? 60000
            : 250000
      assert.ok(extra > 0 && extra <= budget, url + ' additional initial JS ' + extra)
      const app = entity('WebApplication')
      assert.equal(app.url, url)
      assert.equal(entity('WebPage').mainEntity['@id'], app['@id'])
      assert.equal(app.name, DomUtils.textContent(elements('h1')[0]))
      assert.deepEqual(
        app.offers.map((o) => Math.round(Number(o.price) * 100)),
        [0, ...Object.values(cents.prod)],
      )
      for (const o of app.offers) {
        assert.equal(o.priceCurrency, 'USD')
        assert.equal(o.url, address(lang, '/pricing'))
        if (o.price) assert.ok(body.includes('$' + o.price), url)
      }
      const questions = entity('FAQPage').mainEntity
      assert.ok(questions.length >= 3, url)
      for (const q of questions) {
        assert.ok(body.includes(q.name) && body.includes(q.acceptedAnswer.text), url + ' ' + q.name)
      }
    }
  }
assert.equal(titles.size, urls.length)
assert.equal(descriptions.size, urls.length)
assert.ok(statSync('dist/site-card.png').size > 0)
console.log(
  'PASS',
  urls.length,
  'unique indexable pages, localized links, tool offers, FAQs, directory and per-route budgets',
)
