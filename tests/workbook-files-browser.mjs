// Use the Chinese template to prepare an XLSX workbook with real Excel date cells.
// The first sheet is a decoy. The second contains the data in reversed column order.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { read, utils, write } from '@e965/xlsx'
import { readCSV } from '../src/data.js'
import { label, mapping, run } from '../src/batch.ts'

const base = process.env.YEPMIX_URL || 'http://127.0.0.1:4173'
const cases = JSON.parse(readFileSync('tests/jobCases.json'))
const { messages } = JSON.parse(readFileSync('src/locales/zh.json'))
const tr = (x) => messages[x] ?? x
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  proxy:
    base.startsWith('https:') && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
})
function asWorkbook(job, head, rows) {
  const values = rows.map((r) =>
    r.map((cell, j) => {
      const field = job.fields[j]
      if (field.startsWith('@')) return Date.parse(cell + 'T00:00:00Z') / 86400000 + 25569
      return /^[$~#+%]/.test(field) ? Number(cell) : cell
    }),
  )
  const sheet = utils.aoa_to_sheet([head, ...values].map((r) => [...r].reverse()))
  job.fields.forEach((f, j) => {
    if (f.startsWith('@'))
      rows.forEach((_, i) => {
        sheet[utils.encode_cell({ r: i + 1, c: head.length - j - 1 })].z = 'mm/dd/yyyy'
      })
  })
  const book = utils.book_new()
  utils.book_append_sheet(book, utils.aoa_to_sheet([['Notes'], ['Use the second sheet']]), 'Notes')
  utils.book_append_sheet(book, sheet, 'Data')
  return write(book, { type: 'buffer', bookType: 'xlsx' })
}

async function check(slug) {
  const job = (await import('../src/jobs/' + slug + '.ts')).default
  const p = await browser.newPage()
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return
    if (
      url.origin !== base ||
      (r.method() !== 'GET' && !/^\/api\/payments\/(access|status)$/.test(url.pathname))
    )
      errors.push(url.pathname)
  })
  async function download(locator) {
    const [dl] = await Promise.all([p.waitForEvent('download'), locator.click()])
    return readFileSync(await dl.path())
  }
  try {
    await p.goto(base + '/zh/' + slug)
    await p.locator('#root[data-ready]').waitFor()
    const csv = await download(p.locator('.task .mailRow button.link'))
    const { head, rows } = readCSV(csv.toString('utf8'))
    assert.deepEqual(
      head,
      job.fields.map((f) => tr(label(f))),
    )
    assert.deepEqual(rows, job.sample)
    assert.equal(await p.locator('.exportMeter strong').innerText(), '剩余免费次数 · 3 / 3')
    const data = asWorkbook(job, head, rows)
    await p
      .locator('input[type=file]')
      .setInputFiles({
        name: 'test.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: data,
      })
    await p.getByRole('combobox').filter({ hasText: 'Notes' }).click()
    await p.getByRole('option', { name: 'Data', exact: true }).click()
    await p.locator('.reports fieldset .btn').click()
    await p.locator('.redError,.reportScroll').first().waitFor()
    assert.deepEqual(await p.locator('.redError').allTextContents(), [])
    const result = read(await download(p.locator('.reportAnchor .btn')))
    const expected = run(job, { head, rows }, mapping(job, head, tr)).tables
    assert.deepEqual(
      result.SheetNames,
      expected.map((t) => tr(t.name)),
    )
    for (const t of expected) {
      const sheet = result.Sheets[tr(t.name)]
      const all = utils.sheet_to_json(sheet, { header: 1, defval: '' })
      const headers = t.head.map((h, i) => (t.rawColumns?.includes(i) ? h : tr(h)))
      assert.deepEqual(all, [headers, ...t.rows])
      assert.ok(!Object.values(sheet).some((c) => c?.f))
    }
    assert.deepEqual(errors, [])
    console.log('PASS', slug, 'CSV template, sheet selection, typed values and all exported cells')
  } catch (e) {
    console.error('FAIL', slug, errors)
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
