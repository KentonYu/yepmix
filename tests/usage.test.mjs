import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../payments/worker.ts'
import { toolSlugs } from '../src/offers.ts'
import { pages, stages } from '../src/usageEvents.ts'

const origin = 'https://yepmix.com'
const tool = 'order-profit-report'
const data = [
  tool,
  'zh',
  'small',
  [
    ['view', ''],
    ['checkout', 'day'],
  ],
]
function fixture() {
  const points = []
  const env = { CREEM_MODE: 'prod', USAGE: { writeDataPoint: (point) => points.push(point) } }
  async function submit(payload = data, headers = {}, path = '/api/usage') {
    const body = JSON.stringify(payload)
    const response = await worker.fetch(
      new Request(origin + path, {
        method: 'POST',
        body,
        headers: {
          origin,
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(body)),
          ...headers,
        },
      }),
      env,
    )
    assert.equal(response.headers.has('set-cookie'), false)
    return response.status
  }
  return { points, submit, env }
}
test('only known page dimensions, events and plans are written, without payment state', async () => {
  const { points, submit } = fixture()
  assert.equal(await submit(), 204)
  assert.deepEqual(points, [
    { indexes: [tool], blobs: ['view', tool, 'zh', 'small', ''] },
    { indexes: [tool], blobs: ['checkout', tool, 'zh', 'small', 'day'] },
  ])
  for (const page of [...pages, ...Object.values(toolSlugs)]) {
    assert.equal(await submit([page, 'fr', 'large', [['view', '']]]), 204)
  }
  for (const stage of stages) {
    const plan = ['paid_access', 'checkout', 'checkout_error'].includes(stage) ? 'single' : ''
    assert.equal(
      await submit([stage === 'search' ? 'home' : tool, 'en', 'small', [[stage, plan]]]),
      204,
    )
  }
})
test('reject entire batches containing raw data, forged sales, unexpected fields and duplicate events', async () => {
  const { points, submit } = fixture()
  for (const extra of [
    ['purchase', 'day'],
    ['view', ''],
    ['download', 'secret'],
    ['download', '', 123],
    ['checkout', ''],
    ['view'],
    {},
    null,
    ['__proto__', ''],
    ['search', ''],
  ]) {
    assert.equal(await submit([tool, 'de', 'large', [['view', ''], extra]]), 400)
  }
  for (const payload of [
    null,
    {},
    [...data, 'secret'],
    [tool + '?secret', 'zh', 'small', data[3]],
    ['private.csv', 'zh', 'small', data[3]],
    [tool, 'zh', '1234', data[3]],
    [tool, 'en-US', 'large', data[3]],
    [tool, 'zh', 'small', []],
  ]) {
    assert.equal(await submit(payload), 400)
  }
  for (const h of [
    { origin: 'https://elsewhere.example' },
    { cookie: 'private' },
    { referer: origin },
    { authorization: 'test' },
    { 'Content-Type': 'text/plain' },
  ])
    assert.equal(await submit(data, h), 403)
  assert.equal(await submit(data, {}, '/api/usage?q=private'), 403)
  assert.equal(await submit('x'.repeat(777)), 413)
  assert.equal(await submit('x'.repeat(777), { 'Content-Length': '1' }), 413)
  assert.equal(points.length, 0)
})
test('signals, sandbox, unavailable binding, throttling and write failures are safe', async () => {
  const { env, points, submit } = fixture()
  for (const h of [{ DNT: '1' }, { 'Sec-GPC': '1' }]) assert.equal(await submit(data, h), 204)
  env.CREEM_MODE = 'test'
  assert.equal(await submit(), 404)
  env.CREEM_MODE = 'prod'
  env.USAGE_LIMIT = { limit: async () => ({ success: false }) }
  assert.equal(await submit(), 429)
  delete env.USAGE_LIMIT
  assert.equal(points.length, 0)
  delete env.USAGE
  assert.equal(await submit(), 404)
  env.USAGE = {
    writeDataPoint() {
      throw Error('offline')
    },
  }
  assert.equal(await submit(), 204)
})
