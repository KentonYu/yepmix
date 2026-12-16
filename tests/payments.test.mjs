import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../payments/worker.ts'
const origin = 'https://checkout-test.yepmix.com'
async function suite(t) {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync('payments/migrations/0001_orders.sql', 'utf8'))
  const DB = {
    prepare(s) {
      const stmt = sql.prepare(s)
      return {
        bind(...args) {
          return { first: () => stmt.get(...args), run: () => ({ meta: stmt.run(...args) }) }
        },
      }
    },
    batch: (queries) => queries.map((q) => q.run()),
  }
  const env = {
    DB,
    CREEM_API_KEY: 'creem_test_fixture',
    CREEM_MODE: 'test',
    CREEM_PRODUCT_ID: 'prod_fixture',
    CREEM_WEBHOOK_SECRET: 'webhook',
    SESSION_SECRET: 'session',
    TEST_INVITE: 'invite',
    CHECKOUT_ENABLED: 'true',
  }
  const path = '/api/payments/'
  const send = (part, init) => worker.fetch(new Request(origin + part, init), env)
  const enter = async () => (await send('/try/invite')).headers.get('Set-Cookie').split(';')[0]
  const cookie = await enter()
  const batch = crypto.randomUUID()
  const request = async (action = 'status', user = cookie, key = batch) =>
    (
      await send(path + action, {
        method: 'POST',
        headers: { origin, cookie: user, 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch: key }),
      })
    ).json()
  let c,
    calls = 0
  t.mock.method(globalThis, 'fetch', async (url, opt) => {
    if (opt.method === 'POST') {
      calls++
      const { request_id, product_id } = JSON.parse(opt.body)
      c = {
        mode: 'test',
        id: 'ch_' + calls,
        status: 'pending',
        request_id,
        product: product_id,
        checkout_url: 'https://creem.io/test',
      }
    }
    return Response.json(c)
  })
  const event = (time = 1) => ({
    id: 'evt_' + time,
    eventType: 'checkout.completed',
    object: {
      ...c,
      status: 'completed',
      order: {
        id: 'ord_' + calls,
        product: c.product,
        status: 'paid',
        mode: 'test',
        type: 'onetime',
        currency: 'USD',
        amount: 399,
        amount_due: 399,
        amount_paid: 399,
      },
    },
  })
  async function webhook(data, secret = 'webhook') {
    const body = JSON.stringify(data)
    const sig = createHmac('sha256', secret).update(body).digest('hex')
    return (
      await send(path + 'webhook', { method: 'POST', headers: { 'creem-signature': sig }, body })
    ).status
  }
  return {
    env,
    sql,
    enter,
    send,
    request,
    event,
    webhook,
    calls: () => calls,
    settle: () => {
      c = event().object
    },
  }
}

test('checkout return stays in the chosen language and cannot grant access', async (t) => {
  const { send, request } = await suite(t)
  for (const lang of ['fr', 'es', 'de', 'ja']) {
    const res = await send('/' + lang + '/checkout/return?status=paid')
    const html = await res.text()
    assert.equal(res.status, 200)
    assert.ok(html.includes('lang="' + lang + '"'))
    assert.ok(html.includes('href="/' + lang + '/split-csv-by-column"'))
    assert.match(res.headers.get('x-robots-tag'), /noindex/)
  }
  assert.equal((await request()).state, 'new')
})

test('only the original session can resume a checkout, simultaneous clicks reuse the same order', async (t) => {
  const { request, enter, send, calls, env } = await suite(t)
  await Promise.all([request('start'), request('start')])
  assert.equal((await request('start')).state, 'pending')
  assert.equal(calls(), 1)
  assert.equal((await request('status', await enter())).state, 'new')
  await send('/checkout/return?status=paid')
  assert.equal((await request()).state, 'pending')
  assert.equal((await send('/api/payments/start', { method: 'POST' })).status, 403)
  env.CHECKOUT_ENABLED = 'false'
  assert.equal((await request('start', undefined, crypto.randomUUID())).state, 'paused')
})
test('signature, price, paid amount, product, currency, mode and ID must match', async (t) => {
  const { request, webhook, event } = await suite(t)
  await request('start')
  assert.equal(await webhook(event(), 'invalid'), 401)
  for (const bad of [
    { amount: 1 },
    { amount_paid: 0 },
    { status: 'pending' },
    { product: 'elsewhere' },
    { currency: 'EUR' },
    { mode: 'prod' },
  ]) {
    const e = event()
    Object.assign(e.object.order, bad)
    assert.equal(await webhook(e), 400)
  }
  const different = event()
  different.object.id = 'ch_other'
  assert.equal(await webhook(different), 400)
  assert.equal((await request()).state, 'pending')
})
test('retrying and replaying completion do not extend access or undo refunds', async (t) => {
  const { request, webhook, event, sql, env } = await suite(t)
  await request('start')
  const e = event()
  await webhook(e)
  const paid = await request()
  assert.equal(paid.state, 'paid')
  assert.ok(paid.expires > Date.now() + 86300000)
  await webhook(e)
  assert.equal(sql.prepare('SELECT count(*) n FROM events').get().n, 1)
  env.CHECKOUT_ENABLED = 'false'
  assert.equal((await request()).expires, paid.expires)
  await webhook({
    id: 'evt_rev',
    eventType: 'refund.created',
    object: { status: 'succeeded', transaction: { mode: 'test', order: e.object.order.id } },
  })
  await webhook(event(2))
  assert.equal((await request()).state, 'revoked')
})
test('early disputes take priority over late completion', async (t) => {
  const { request, webhook, event } = await suite(t)
  await request('start')
  await webhook({
    id: 'evt_rev',
    eventType: 'dispute.created',
    object: { transaction: { mode: 'test', order: event().object.order.id } },
  })
  await webhook(event())
  assert.equal((await request()).state, 'revoked')
})
test('status recovers a missed webhook, expired orders require explicit restart', async (t) => {
  const { request, sql, settle, calls } = await suite(t)
  await request('start')
  settle()
  sql.exec('UPDATE orders SET checked=0')
  assert.equal((await request()).state, 'paid')
  sql.exec('UPDATE orders SET expires=1')
  assert.equal((await request()).state, 'expired')
  assert.equal(calls(), 1)
  await request('start')
  assert.equal(calls(), 2)
})
