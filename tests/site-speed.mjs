// Compare cold navigations under the same lab settings, not field Web Vitals.
import { chromium } from 'playwright'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
const dir = process.env.BUILD_DIR
const root = resolve(dir || 'dist')
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = resolve(
    root,
    '.' + (path === '/' ? '/index' : path) + (extname(path) ? '' : '.html'),
  )
  try {
    if (!file.startsWith(root + sep)) throw Error()
    const body = readFileSync(file)
    const kind = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.woff2': 'font/woff2',
      '.svg': 'image/svg+xml',
    }[extname(file)]
    const compress = kind === 'text/javascript' || kind === 'text/css'
    const bytes = compress ? gzipSync(body, { level: 6 }) : body
    res
      .writeHead(200, {
        'Content-Type': kind || 'application/octet-stream',
        'Content-Length': bytes.length,
        ...(compress ? { 'Content-Encoding': 'gzip' } : {}),
      })
      .end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
if (dir) await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const base = dir
  ? 'http://127.0.0.1:' + server.address().port
  : process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  ...(base.startsWith('https:') && process.env.HTTPS_PROXY
    ? { proxy: { server: process.env.HTTPS_PROXY } }
    : {}),
})
try {
  for (const path of (
    process.env.ROUTES || '/ /pdf-to-excel /margin-calculator /csv-editor /de/bulk-fill-pdf-forms'
  ).split(' ')) {
    const runs = []
    for (let i = 0; i < Number(process.env.RUNS || 3); i++) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      })
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 80,
        downloadThroughput: 500000,
        uploadThroughput: 200000,
      })
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await page.addInitScript(() => {
        window.metrics = { lcp: 0, cls: 0, blocking: 0 }
        for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask']) {
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (type === 'layout-shift' && !e.hadRecentInput) window.metrics.cls += e.value
              if (type === 'largest-contentful-paint') window.metrics.lcp = e.startTime
              if (type === 'longtask') window.metrics.blocking += Math.max(0, e.duration - 50)
            }
          }).observe({ type, buffered: true })
        }
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      const response = await page.goto(base + path, { waitUntil: 'networkidle' })
      // On a busy device the performance observer can run after network idle.
      await page.waitForFunction(() => window.metrics.lcp > 0, undefined, { timeout: 5000 })
      if (!response.ok() || errors.length)
        throw Error([path, response.status(), ...errors].join(' '))
      const metrics = await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0]
        const assets = performance.getEntriesByType('resource')
        const js = assets.filter((e) => e.name.endsWith('.js'))
        const sum = (list, key) => list.reduce((n, e) => n + e[key], 0)
        return {
          html: nav.encodedBodySize,
          requests: 1 + assets.length,
          js: sum(js, 'encodedBodySize'),
          decodedJS: sum(js, 'decodedBodySize'),
          total: nav.encodedBodySize + sum(assets, 'encodedBodySize'),
          ttfb: nav.responseStart,
          fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
          dcl: nav.domContentLoadedEventEnd,
          ...window.metrics,
        }
      })
      runs.push(metrics)
      await page.close()
    }
    const median = Object.fromEntries(
      Object.keys(runs[0]).map((k) => [
        k,
        +runs
          .map((r) => r[k])
          .sort((a, b) => a - b)
          [Math.floor(runs.length / 2)].toFixed(3),
      ]),
    )
    console.log(JSON.stringify({ path, median, runs }))
  }
} finally {
  await browser.close()
  server.close()
}
