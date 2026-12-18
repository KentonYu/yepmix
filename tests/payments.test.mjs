import { offers, requiresPayment, toolSlugs } from '../src/offers.ts'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../payments/worker.ts'
const origin = 'https://checkout-test.yepmix.com'
async function suite(t, mode = 'test') {
  const live = mode === 'prod'
  const origin = live ? 'https://yepmix.com' : 'https://checkout-test.yepmix.com'
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync('payments/migrations/0001_orders.sql', 'utf8'))
  sql.exec(readFileSync('payments/migrations/0002_pro.sql', 'utf8'))
  const DB = {
    prepare(s) {
      const stmt = sql.prepare(s)
      return {
        bind(...args) {
          return {
            first: () => stmt.get(...args),
            run: async () => stmt.columns().length
              ? { results: stmt.all(...args) }
              : { meta: stmt.run(...args) },
          }
        },
      }
    },
    batch: (queries) => Promise.all(queries.map((q) => q.run())),
  }
  const env = {
    DB,
    CREEM_API_KEY: live ? 'creem_production_fixture' : 'creem_test_fixture',
    CREEM_MODE: mode,
    CREEM_PRODUCT_ID: 'prod_fixture',
    CREEM_EXCEL_PRODUCT_ID: 'prod_excel',
    CREEM_LOOKUP_PRODUCT_ID: 'prod_lookup',
    CREEM_BARS_PRODUCT_ID: 'prod_bars',
    CREEM_SINGLE_ALL: 'prod_generic',
    CREEM_SINGLE_CSV: 'prod_v2_csv',
    CREEM_SINGLE_EXCEL: 'prod_v2_excel',
    CREEM_SINGLE_LOOKUP: 'prod_v2_lookup',
    CREEM_SINGLE_BARS: 'prod_v2_bars',
    CREEM_MONTH_PRODUCT_ID: 'prod_pro',
    CREEM_DAY_PRODUCT_ID: 'prod_day',
    CREEM_WEBHOOK_SECRET: 'webhook',
    SESSION_SECRET: 'session',
    TEST_INVITE: 'invite',
    CHECKOUT_ENABLED: 'true',
  }
  const path = '/api/payments/'
  const send = (part, init) => worker.fetch(new Request(origin + part, init), env)
  const batch = crypto.randomUUID()
  const enter = async () => {
    const res = live
      ? await send(path + 'status', {
          method: 'POST',
          headers: { origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch }),
        })
      : await send('/try/invite')
    return res.headers.get('Set-Cookie').split(';')[0]
  }
  const cookie = await enter()
  const request = async (action = 'status', user = cookie, key = batch, tool, plan) =>
    (
      await send(path + action, {
        method: 'POST',
        headers: { origin, cookie: user, 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch: key, tool, plan }),
      })
    ).json()
  let successURL,
    c,
    calls = 0
  const end = Date.now() + 30 * 86400000
  const sub = {
    id: 'sub_test',
    mode,
    customer: 'cust_test',
    product: 'prod_pro',
    status: 'active',
    current_period_end_date: new Date(end).toISOString(),
    last_transaction: {
      id: 'tran_1',
      subscription: 'sub_test',
      mode,
      status: 'paid',
      amount: live ? 599 : 699,
      amount_paid: live ? 599 : 699,
      currency: 'USD',
      period_end: end,
      order: 'ord_1',
    },
  }
  const account = async (action, user = cookie, fields = {}) =>
    (
      await send(path + 'pro', {
        method: 'POST',
        headers: { origin, cookie: user, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...fields }),
      })
    ).json()
  t.mock.method(globalThis, 'fetch', async (url, opt) => {
    const root = live ? 'https://api.creem.io/v1/' : 'https://test-api.creem.io/v1/'
    assert.ok(url.startsWith(root))
    if (url === root + 'subscriptions?subscription_id=sub_test') return Response.json(sub)
    if (opt.method === 'POST') {
      calls++
      successURL = JSON.parse(opt.body).success_url
      const { request_id, product_id } = JSON.parse(opt.body)
      c = {
        mode,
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
        mode,
        type: 'onetime',
        currency: 'USD',
        amount: c.product === 'prod_day' ? (live ? 299 : 399) : live ? 100 : 199,
        amount_due: c.product === 'prod_day' ? (live ? 299 : 399) : live ? 100 : 199,
        amount_paid: c.product === 'prod_day' ? (live ? 299 : 399) : live ? 100 : 199,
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
    account,
    cookie,
    sub,
    batch,
    sql,
    enter,
    send,
    request,
    event,
    webhook,
    calls: () => calls,
    returnURL: () => successURL,
    settle: (object = event().object) => {
      c = object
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

test('free limits include the boundary and sample batches', () => {
  for (const [tool, limit] of Object.entries({ csv: 3, excel: 3, lookup: 500, bars: 20 })) {
    assert.equal(requiresPayment(tool, limit, false), false)
    assert.equal(requiresPayment(tool, limit + 1, false), true)
    assert.equal(requiresPayment(tool, limit + 1, true), false)
  }
  assert.equal(requiresPayment('clean', 99999, false), false)
})
test('all four products use distinct checkouts for the same browser and batch', async (t) => {
  const { request, webhook, event, send, returnURL, calls } = await suite(t)
  for (const [key, product, cents] of [
    ['csv', 'prod_v2_csv', 199],
    ['excel', 'prod_v2_excel', 199],
    ['lookup', 'prod_v2_lookup', 199],
    ['bars', 'prod_v2_bars', 199],
  ]) {
    const start = await request('start', undefined, undefined, key)
    assert.equal(start.state, 'pending', key + JSON.stringify(start))
    assert.equal(event().object.product, product)
    assert.equal(returnURL(), origin + '/checkout/return' + (key === 'csv' ? '' : '/' + key))
    const html = await (await send(new URL(returnURL()).pathname)).text()
    assert.ok(html.includes('href="/' + offers[key].slug + '"'))
    const receipt = event(calls())
    assert.equal(receipt.object.order.amount, cents)
    const other = structuredClone(receipt)
    other.object.product = key === 'bars' ? 'prod_lookup' : 'prod_bars'
    assert.equal(await webhook(other), 400)
    assert.equal(await webhook(receipt), 200)
    assert.equal((await request('status', undefined, undefined, key)).state, 'paid')
  }
  assert.equal(calls(), 4)
  assert.equal((await request()).state, 'paid')
  assert.equal(
    await webhook({
      id: 'evt_refund',
      eventType: 'refund.created',
      object: { transaction: { order: 'ord_4', mode: 'test' } },
    }),
    200,
  )
  assert.equal((await request('status', undefined, undefined, 'bars')).state, 'revoked')
  assert.equal((await request('status', undefined, undefined, 'lookup')).state, 'paid')
})
test('unconfigured and unsupported products cannot create an order', async (t) => {
  const { env, request, calls } = await suite(t)
  delete env.CREEM_SINGLE_BARS
  assert.equal((await request('start', undefined, undefined, 'bars')).state, 'paused')
  for (const key of ['unknown', 'constructor', '__proto__', null])
    assert.ok((await request('start', undefined, undefined, key)).error)
  assert.equal(calls(), 0)
})

test('Chinese checkout returns keep the tool and language for every plan', async (t) => {
  const { send } = await suite(t)
  for (const [suffix, path, label] of [
    ['', '/split-csv-by-column', '重新打开按列拆分 CSV'],
    ['/pdftext', '/pdf-to-text-ocr', '重新打开工具'],
    ['/day', '', '24 小时'],
    ['/month', '/help#pro', '每月自动续费'],
  ]) {
    const page = await send('/zh/checkout/return' + suffix)
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.ok(html.includes('<html lang="zh">') && html.includes(label))
    assert.ok(html.includes('href="/zh' + path + '"'))
  }
})

test('a day pass is shared across tools and batches for one session and expires once', async (t) => {
  const { request, enter, calls, event, webhook, sql, returnURL, send } = await suite(t)
  const start = (tool) => request('start', undefined, crypto.randomUUID(), tool, 'day')
  await Promise.all([start('bars'), start('excel')])
  const pass = await start('csv')
  assert.equal(pass.state, 'pending')
  assert.equal(calls(), 1)
  assert.equal(returnURL(), origin + '/checkout/return/day')
  const html = await (await send('/ja/checkout/return/day')).text()
  assert.match(html, /24時間/)
  assert.ok(html.includes('href="/ja"'))
  const paid = event()
  assert.equal(paid.object.product, 'prod_day')
  const wrong = structuredClone(paid)
  Object.assign(wrong.object.order, { amount: 199, amount_paid: 199, amount_due: 199 })
  assert.equal(await webhook(wrong), 400)
  const before = Date.now()
  assert.equal(await webhook(paid), 200)
  const grant = await request()
  assert.ok(grant.expires >= before + 86400000 && grant.expires <= Date.now() + 86400000)
  assert.equal(grant.plan, 'day')
  assert.equal(grant.state, 'paid')
  assert.equal(grant.reference, pass.reference)
  await webhook(paid)
  for (const key of Object.keys(offers)) {
    assert.deepEqual(await request('start', undefined, crypto.randomUUID(), key, 'single'), grant)
  }
  assert.equal((await request('status', await enter())).state, 'new')
  assert.equal(calls(), 1)
  sql.exec('UPDATE orders SET expires=1')
  assert.equal((await request()).state, 'new')
  assert.equal((await request('status', undefined, undefined, 'csv', 'day')).state, 'expired')
  assert.equal((await start('lookup')).state, 'pending')
  assert.equal(calls(), 2)
})
test('a missed day webhook is recovered on another tool, refund removes the pass only', async (t) => {
  const { request, settle, sql, event, webhook, calls } = await suite(t)
  await request('start')
  await webhook(event())
  assert.equal((await request('start', undefined, undefined, 'csv', 'day')).plan, 'single')
  assert.equal(calls(), 1)
  const next = crypto.randomUUID()
  await request('start', undefined, next, 'excel', 'day')
  settle()
  sql.exec('UPDATE orders SET checked=0')
  assert.equal((await request('status', undefined, next, 'bars')).plan, 'day')
  await webhook({
    id: 'evt_ref',
    eventType: 'refund.created',
    object: { transaction: { mode: 'test', order: 'ord_2' } },
  })
  assert.equal((await request('status', undefined, next, 'bars')).state, 'new')
  assert.equal((await request('status', undefined, next, 'bars', 'day')).state, 'revoked')
  assert.equal((await request()).plan, 'single')
  assert.equal((await request()).state, 'paid')
})
test('legacy orders verify the old product and total, then restore without a new purchase', async (t) => {
  const { request, sql, event, webhook, calls, batch } = await suite(t)
  for (const [tool, id, cents] of [
    ['csv', 'prod_fixture', 399],
    ['bars', 'prod_bars', 499],
  ]) {
    const start = await request('start', undefined, batch, tool)
    sql
      .prepare('UPDATE orders SET batch=? WHERE id=?')
      .run(tool === 'csv' ? batch : tool + ':' + batch, start.reference)
    const e = event(calls())
    e.object.product = e.object.order.product = id
    assert.equal(await webhook(e), 400)
    Object.assign(e.object.order, { amount: cents, amount_paid: cents, amount_due: cents })
    assert.equal(await webhook(e), 200)
    const paid = await request('start', undefined, batch, tool)
    assert.equal(paid.state, 'paid')
    assert.equal(paid.reference, start.reference)
  }
  assert.equal(calls(), 2)
})
test('unsupported plans never start a checkout', async (t) => {
  const { request, calls } = await suite(t)
  for (const value of [null, 'year', 'constructor', {}, ''])
    assert.ok((await request('start', undefined, undefined, 'csv', value)).error)
  assert.equal(calls(), 0)
})

const credentials = { email: 'test@example.com', license: 'ABCDE-FGHIJ-KLMNO-PQRST-UVWXY' }
async function proFixture(t, mode = 'test') {
  const api = await suite(t, mode)
  const { account, event, webhook, sub } = api
  const first = await account('start')
  assert.equal(first.state, 'pending')
  const paid = event()
  Object.assign(paid.object.order, {
    type: 'recurring',
    amount: mode === 'prod' ? 599 : 699,
    amount_paid: mode === 'prod' ? 599 : 699,
    amount_due: mode === 'prod' ? 599 : 699,
  })
  Object.assign(paid.object, {
    customer: { id: 'cust_test', email: credentials.email },
    subscription: sub.id,
    license_keys: [{ mode, product_id: 'prod_pro', status: 'inactive', key: credentials.license }],
  })
  const notify = (kind) =>
    webhook({
      id: crypto.randomUUID(),
      eventType: 'subscription.' + kind,
      object: { id: sub.id, mode: sub.mode, product: sub.product },
    })
  return { ...api, first, paid, notify }
}
test('monthly checkout recovers across tools and devices without storing the email or license', async (t) => {
  const { first, request, returnURL, send, enter, account, calls, paid, webhook, sql, sub } =
    await proFixture(t)
  assert.equal(returnURL(), origin + '/checkout/return/month')
  assert.match(await (await send('/fr/checkout/return/month')).text(), /fr\/help#pro/)
  assert.equal(
    (await request('start', undefined, crypto.randomUUID(), 'bars', 'month')).reference,
    first.reference,
  )
  assert.equal(await webhook(paid), 200)
  const grant = await request('start', undefined, crypto.randomUUID(), 'excel', 'day')
  assert.equal(grant.state, 'paid')
  assert.equal(grant.expires, sub.last_transaction.period_end)
  assert.equal(grant.plan, 'month')
  assert.equal(calls(), 1)
  const user = await enter()
  assert.equal((await request('status', user)).state, 'new')
  assert.ok((await account('restore', user, { ...credentials, email: 'other@example.com' })).error)
  assert.ok((await account('restore', user, { ...credentials, license: 'invalid' })).error)
  assert.equal((await account('restore', user, credentials)).state, 'paid')
  assert.deepEqual(await request('status', user), grant)
  assert.equal((await account('logout', user)).state, 'new')
  assert.equal((await account('logout')).state, 'new')
  assert.equal(await webhook(paid), 200)
  assert.equal((await request()).state, 'new')
  const stored = JSON.stringify(sql.prepare('SELECT * FROM pro_subscriptions').get())
  assert.ok(!stored.includes(credentials.email) && !stored.includes(credentials.license))
})
test('subscription events refresh verified invoices, not callback claims, and refund revokes the renewed term', async (t) => {
  const { sub, notify, account, webhook, paid, calls } = await proFixture(t)
  await notify('paid')
  await webhook(paid)
  const invoice = sub.last_transaction
  const end = invoice.period_end + 31 * 86400000
  sub.current_period_end_date = new Date(end).toISOString()
  await notify('active')
  assert.equal((await account('status')).expires, invoice.period_end)
  Object.assign(invoice, { period_end: end, order: 'ord_renewal', id: 'tran_renewal' })
  await notify('paid')
  assert.equal((await account('status')).expires, end)
  sub.status = 'scheduled_cancel'
  await notify('scheduled_cancel')
  const member = await account('status')
  assert.equal(member.state, 'paid')
  assert.equal(member.renewal, 'scheduled_cancel')
  sub.status = 'past_due'
  await notify('past_due')
  assert.equal((await account('start')).state, 'paused')
  assert.equal(calls(), 1)
  sub.status = 'active'
  await notify('paid')
  assert.equal((await account('status')).state, 'paid')
  await webhook({
    id: 'evt_ref',
    eventType: 'refund.created',
    object: { transaction: { mode: 'test', id: 'tran_renewal', order: 'ord_renewal' } },
  })
  await notify('paid')
  assert.equal((await account('status')).state, 'paused')
  await webhook(paid)
  assert.equal((await account('status')).state, 'paused')
  sub.status = 'canceled'
  await notify('canceled')
  await notify('paid')
  assert.equal((await account('status')).state, 'expired')
})
test('monthly checks reject wrong orders, bad invoices and expired billing periods', async (t) => {
  const { paid, sub, notify, account, webhook, request, settle, sql } = await proFixture(t)
  for (const mismatch of [
    { type: 'onetime' },
    { amount: 199 },
    { amount_paid: 0 },
    { currency: 'EUR' },
  ]) {
    const bad = structuredClone(paid)
    Object.assign(bad.object.order, mismatch)
    assert.equal(await webhook(bad), 400)
  }
  const wrong = structuredClone(paid)
  wrong.object.license_keys[0].product_id = 'prod_bad'
  assert.equal(await webhook(wrong), 400)
  sub.last_transaction.amount_paid = 0
  settle(paid.object)
  sql.exec('UPDATE orders SET checked=0')
  assert.equal((await account('status')).state, 'paused')
  sub.last_transaction.amount_paid = 699
  await notify('paid')
  assert.equal((await request()).state, 'paid')
  sub.last_transaction.period_end = Date.now() - 1
  sql.exec('UPDATE pro_subscriptions SET checked=0')
  assert.equal((await request()).state, 'new')
  assert.equal((await account('status')).state, 'paused')
})

test('Pro pending orders are shared, cancellations keep only the remaining term and allow resubscribing', async (t) => {
  const { request, account, calls, webhook, notify, paid, sub, sql } = await proFixture(t)
  await Promise.all([
    account('start'),
    request('start', undefined, crypto.randomUUID(), 'excel', 'month'),
  ])
  assert.equal(calls(), 1)
  sub.status = 'scheduled_cancel'
  await webhook(paid)
  assert.equal((await account('status')).state, 'paid')
  sub.current_period_end_date = new Date(Date.now() - 1).toISOString()
  sql.exec('UPDATE pro_subscriptions SET checked=0')
  assert.notEqual((await account('status')).state, 'paid')
  sub.status = 'canceled'
  await notify('canceled')
  assert.equal((await account('start')).state, 'pending')
  assert.equal((await account('status')).state, 'pending')
  assert.equal(calls(), 2)
})
test('disputed monthly payments cannot grant access even if the checkout arrives late', async (t) => {
  const { request, account, webhook, paid } = await proFixture(t)
  await webhook({
    id: 'evt_early',
    eventType: 'dispute.created',
    object: { transaction: { mode: 'test', id: 'tran_1' } },
  })
  await webhook(paid)
  assert.equal((await account('status')).state, 'paused')
  assert.equal((await request()).state, 'new')
})

test('production only issues a session for valid same-origin status requests', async (t) => {
  const { send, batch, calls } = await suite(t, 'prod')
  const post = (endpoint, body, origin = 'https://yepmix.com') =>
    send('/api/payments/' + endpoint, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal((await post('day', { action: 'start' })).status, 403)
  assert.equal((await post('day', { action: 'status', tool: 'csv' })).status, 400)
  assert.equal((await post('day', { action: 'status' }, 'https://example.com')).status, 403)
  const access = await post('access', { batch, tool: 'redact', plan: 'single' })
  assert.deepEqual(await access.json(), { state: 'new', plan: 'single' })
  assert.equal(access.headers.get('set-cookie'), null)
  assert.equal((await post('access', { batch, tool: 'not-a-tool' })).status, 400)
  assert.equal((await post('access', { batch, tool: 'sku', file: 'secret' })).status, 400)
  assert.equal((await post('start', { batch })).status, 403)
  assert.equal((await post('pro', { action: 'start' })).status, 403)
  assert.equal((await post('status', { batch }, 'https://elsewhere.example')).status, 403)
  assert.equal((await post('status', { batch: 'invalid' })).status, 400)
  for (const [endpoint, body] of [
    ['day', { action: 'status' }],
    ['pro', { action: 'status' }],
    ['status', { batch }],
  ]) {
    const response = await post(endpoint, body)
    assert.equal((await response.json()).state, 'new')
    assert.match(response.headers.get('set-cookie'), /^__Host-ym=.*HttpOnly.*Secure/)
  }
  assert.equal(calls(), 0)
})

test('production verifies all one-dollar exports and the $2.99 pass independently of test products', async (t) => {
  const { request, event, webhook, enter, returnURL, env } = await suite(t, 'prod')
  const points = []
  env.USAGE = { writeDataPoint: (p) => points.push(p) }
  for (const [tool, plan] of [
    ...Object.keys(toolSlugs).map((tool) => [tool, 'single']),
    ['csv', 'day'],
  ]) {
    const cookie = await enter()
    const batch = crypto.randomUUID()
    const check = (action) => request(action, cookie, batch, tool, plan)
    assert.equal((await check('start')).state, 'pending')
    assert.ok(returnURL().startsWith('https://yepmix.com/checkout/return'))
    const receipt = event(crypto.randomUUID())
    if (!(tool in offers)) assert.equal(receipt.object.order.product, 'prod_generic')
    assert.equal(receipt.object.order.amount, plan === 'day' ? 299 : 100)
    const wrong = structuredClone(receipt)
    Object.assign(wrong.object.order, { amount: 199, amount_due: 199, amount_paid: 199 })
    assert.equal(await webhook(wrong), 400)
    assert.equal(points.length, 0)
    assert.equal(await webhook(receipt), 200)
    assert.equal(await webhook(receipt), 200)
    const page = plan === 'day' ? 'all' : toolSlugs[tool]
    assert.deepEqual(points.splice(0), [
      { indexes: [page], blobs: ['purchase', page, '', '', plan] },
    ])
    assert.equal((await check('status')).state, 'paid')
    assert.equal((await check('access')).state, 'paid')
    assert.equal(
      (await request('access', cookie, batch, tool === 'sku' ? 'csv' : 'sku', 'single')).state,
      plan === 'day' ? 'paid' : 'new',
    )
  }
})
test('converted order requires the full converted charge and the original list price', async (t) => {
  const { request, event, webhook } = await suite(t, 'prod')
  await request('start')
  const paid = event()
  Object.assign(paid.object.order, {
    fx_currency: 'EUR',
    fx_amount: 94,
    amount_due: 94,
    amount_paid: 93,
  })
  assert.equal(await webhook(paid), 400)
  paid.object.order.amount_paid = 94
  assert.equal(await webhook(paid), 200)
})
test('production Pro requires a paid $5.99 invoice and rechecks refunds', async (t) => {
  const { paid, sub, webhook, account, notify, env } = await proFixture(t, 'prod')
  const points = []
  env.USAGE = { writeDataPoint: (p) => points.push(p) }
  assert.equal(await webhook(paid), 200)
  assert.equal(await webhook(paid), 200)
  assert.deepEqual(points, [{ indexes: ['all'], blobs: ['purchase', 'all', '', '', 'month'] }])
  assert.equal((await account('status')).state, 'paid')
  sub.last_transaction.refunded_amount = 599
  assert.equal(await notify('update'), 200)
  assert.notEqual((await account('status')).state, 'paid')
})
async function pricingDay({ send, cookie }, action) {
  const res = await send('/api/payments/day', {
    method: 'POST',
    headers: {
      origin: 'https://yepmix.com',
      cookie,
      'Content-Type': 'application/json',
      'X-YepMix-Language': 'fr',
    },
    body: JSON.stringify({ action }),
  })
  assert.equal(res.status, 200)
  return res.json()
}
test('pricing day pass needs no batch, shares a pending order with tools and unlocks all four', async (t) => {
  const api = await suite(t, 'prod')
  assert.equal((await pricingDay(api, 'status')).state, 'new')
  assert.equal(api.calls(), 0)
  const order = await pricingDay(api, 'start')
  assert.equal(order.state, 'pending')
  assert.equal(api.returnURL(), 'https://yepmix.com/fr/checkout/return/day')
  assert.equal(
    (await api.request('start', undefined, undefined, 'excel', 'day')).reference,
    order.reference,
  )
  assert.equal((await pricingDay(api, 'start')).reference, order.reference)
  const event = api.event()
  assert.equal(event.object.order.amount_paid, 299)
  assert.equal(await api.webhook(event), 200)
  assert.equal((await pricingDay(api, 'start')).state, 'paid')
  for (const id of Object.keys(offers))
    assert.equal((await api.request('status', undefined, crypto.randomUUID(), id)).plan, 'day')
  assert.equal(api.calls(), 1)
})
test('a signed-in Pro member cannot buy a redundant pass from pricing', async (t) => {
  const api = await proFixture(t, 'prod')
  await api.webhook(api.paid)
  const grant = await pricingDay(api, 'start')
  assert.equal(grant.plan, 'month')
  assert.equal(grant.state, 'paid')
  assert.equal(api.calls(), 1)
})
