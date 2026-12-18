import { linkSubscription, membership, monthKey, onSubscription } from './pro.ts'
import { cents, type Plan, isTool, isLegacy, type ToolId } from '../src/offers.ts'
import { purchase } from './usage.ts'
import type { AnalyticsEngineDataset, RateLimit, D1Database } from '@cloudflare/workers-types'

export type Env = {
  USAGE?: AnalyticsEngineDataset
  USAGE_LIMIT?: RateLimit
  DB: D1Database
  ASSETS: { fetch(request: Request): Promise<Response> }
  CREEM_API_KEY: string
  CREEM_MODE: 'test' | 'prod'
  CREEM_PRODUCT_ID?: string
  CREEM_EXCEL_PRODUCT_ID?: string
  CREEM_LOOKUP_PRODUCT_ID?: string
  CREEM_BARS_PRODUCT_ID?: string
  CREEM_SINGLE_ALL?: string
  CREEM_SINGLE_CSV?: string
  CREEM_SINGLE_EXCEL?: string
  CREEM_SINGLE_LOOKUP?: string
  CREEM_SINGLE_BARS?: string
  CREEM_DAY_PRODUCT_ID?: string
  CREEM_MONTH_PRODUCT_ID?: string
  CREEM_WEBHOOK_SECRET: string
  CHECKOUT_ENABLED: string
  TEST_INVITE?: string
  SESSION_SECRET: string
}
type Row = {
  batch: string
  id: string
  state: 'creating' | 'pending' | 'paid' | 'expired' | 'revoked'
  receipt: string | null
  checkout: string | null
  url: string | null
  created: number
  checked: number
  expires: number | null
}
type Identity = string | { id: string }
export type Checkout = {
  subscription?: Identity
  customer?: string | { id: string; email?: string }
  license_keys?: { mode: string; key: string; status: string; product_id: string }[]
  mode: string
  id: string
  request_id: string
  product: Identity
  units?: number
  checkout_url?: string
  status: string
  order?: {
    id: string
    product: Identity
    mode: string
    type: string
    status: string
    amount: number
    amount_paid: number
    amount_due: number
    currency: string
    fx_currency?: string
    fx_amount?: number
    discount_amount?: number
  }
}
export type EventBody = {
  id: string
  eventType: string
  object: Checkout & {
    transaction?: { id?: string; order?: string; mode: string }
  }
}
const day = 86400000
const idOf = (value: Identity) => (typeof value === 'string' ? value : value?.id)
const timestamp = () => Date.now()

// Version the price in the server-owned scope so old checkouts still settle at the quoted amount.
const passKey = 'v2:day'
function product(env: Env, { batch }: Pick<Row, 'batch'>) {
  const rates = cents[env.CREEM_MODE]
  if (batch === monthKey)
    return { key: 'month', id: env.CREEM_MONTH_PRODUCT_ID, cents: rates.month }
  if (batch === passKey) return { key: 'day', id: env.CREEM_DAY_PRODUCT_ID, cents: rates.day }
  const [first, second] = batch.split(':')
  if (first === 'v2') {
    if (!isTool(second)) throw Error('product')
    if (!isLegacy(second)) return { key: second, id: env.CREEM_SINGLE_ALL, cents: rates.single }
    const id = {
      csv: env.CREEM_SINGLE_CSV,
      excel: env.CREEM_SINGLE_EXCEL,
      lookup: env.CREEM_SINGLE_LOOKUP,
      bars: env.CREEM_SINGLE_BARS,
    }[second]
    return { key: second, id, cents: rates.single }
  }
  const key = second ? first : 'csv'
  if (!isLegacy(key)) throw Error('product')
  const id = {
    csv: env.CREEM_PRODUCT_ID,
    excel: env.CREEM_EXCEL_PRODUCT_ID,
    lookup: env.CREEM_LOOKUP_PRODUCT_ID,
    bars: env.CREEM_BARS_PRODUCT_ID,
  }[key]
  return { key, id, cents: key === 'csv' || key === 'excel' ? 399 : 499 }
}

function matches(env: Env, row: Row, checkout: Checkout) {
  const { id } = product(env, row)
  return (
    checkout.mode === env.CREEM_MODE &&
    checkout.request_id === row.id &&
    !!id &&
    idOf(checkout.product) === id &&
    /^ch_[a-zA-Z0-9_-]+$/.test(checkout.id) &&
    (!row.checkout || row.checkout === checkout.id) &&
    (checkout.units ?? 1) === 1
  )
}

async function accept(env: Env, row: Row, c: Checkout, eventId?: string) {
  const o = c.order
  // Creem keeps the order total in USD, but may charge in the buyer's currency.
  // Compare the paid and due amounts to the signed converted total in that case.
  const { id, cents, key } = product(env, row)
  const total = o?.fx_currency && o.fx_currency !== 'USD' ? o.fx_amount : cents
  if (
    !matches(env, row, c) ||
    c.status !== 'completed' ||
    !o ||
    o.status !== 'paid' ||
    o.type !== (row.batch === monthKey ? 'recurring' : 'onetime') ||
    o.mode !== env.CREEM_MODE ||
    !o.id ||
    idOf(o.product) !== id ||
    o.currency !== 'USD' ||
    o.amount !== cents ||
    !total ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    o.amount_paid !== total ||
    o.amount_due !== total ||
    (o.discount_amount ?? 0) !== 0
  )
    return false
  if (row.batch === monthKey) return linkSubscription(env, c)
  const db = env.DB
  const now = timestamp()
  const update = db
    .prepare(
      `UPDATE orders SET
    state=CASE WHEN EXISTS(SELECT 1 FROM events WHERE receipt=? AND kind IN ('refund.created','dispute.created'))
      THEN 'revoked' ELSE 'paid' END,
    checkout=?, receipt=?, expires=?, url=NULL
    WHERE id=? AND state IN ('pending','creating') AND (checkout IS NULL OR checkout=?) RETURNING state`,
    )
    .bind(o.id, c.id, o.id, now + day, row.id, c.id)
  const writes = await db.batch<{ state: string }>(
    eventId ? [record(db, eventId, 'checkout.completed', o.id), update] : [update],
  )
  if (writes.at(-1)?.results?.[0]?.state === 'paid') purchase(env, key)
  return true
}

function record(db: D1Database, id: string, kind: string, receipt: string) {
  return db
    .prepare('INSERT OR IGNORE INTO events(id,kind,receipt,received) VALUES (?,?,?,?)')
    .bind(id, kind, receipt, timestamp())
}

export async function deliver(env: Env, event: EventBody) {
  const { object: c, eventType: kind, id } = event
  if (!id || typeof id !== 'string' || !c) return false
  if (kind === 'checkout.completed') {
    if (!c.request_id) return true
    const row = await env.DB.prepare('SELECT * FROM orders WHERE id=?')
      .bind(c.request_id)
      .first<Row>()
    if (row && row.batch === 'pro:' + row.id)
      return row.checkout === c.id && row.receipt === c.order?.id
    return !row || accept(env, row, c, id)
  }
  if (kind.startsWith('subscription.')) {
    if (c.mode !== env.CREEM_MODE || !c.id?.startsWith('sub_')) return false
    if (env.CREEM_MONTH_PRODUCT_ID && idOf(c.product) === env.CREEM_MONTH_PRODUCT_ID)
      await onSubscription(env, c.id)
    return true
  }
  if (kind === 'refund.created' || kind === 'dispute.created') {
    if (kind === 'refund.created' && ['failed', 'canceled'].includes(c.status)) return true
    const receipt = c.transaction?.order || c.transaction?.id
    if (!receipt || c.transaction?.mode !== env.CREEM_MODE) return false
    // Keep a reversal even if the completion event has not arrived yet.
    await env.DB.batch([
      record(env.DB, id, kind, receipt),
      ...(c.transaction.id && c.transaction.order
        ? [record(env.DB, id + ':tx', kind, c.transaction.id)]
        : []),
      env.DB.prepare(
        "UPDATE orders SET state='revoked',url=NULL WHERE receipt=? AND state='paid'",
      ).bind(receipt),
    ])
  }
  return true
}

async function provider(env: Env, row: Row, siteBase: string) {
  const selected = product(env, row)
  if (!selected.id) throw Error('product')
  const create = !row.checkout
  const path = create ? '' : '?checkout_id=' + encodeURIComponent(row.checkout!)
  const api = env.CREEM_MODE === 'test' ? 'https://test-api.creem.io' : 'https://api.creem.io'
  const res = await fetch(api + '/v1/checkouts' + path, {
    method: create ? 'POST' : 'GET',
    redirect: 'manual',
    headers: {
      'User-Agent': 'YepMix-Checkout/1.0',
      'x-api-key': env.CREEM_API_KEY,
      'Content-Type': 'application/json',
      ...(create ? { 'Idempotency-Key': row.id } : {}),
    },
    signal: AbortSignal.timeout(12000),
    body: create
      ? JSON.stringify({
          product_id: selected.id,
          request_id: row.id,
          units: 1,
          success_url:
            siteBase + '/checkout/return' + (selected.key === 'csv' ? '' : '/' + selected.key),
        })
      : undefined,
  }).catch(() => {
    throw Error('connect')
  })
  if (!res.ok) throw Error('provider-' + res.status)
  const c = (await res.json().catch(() => {
    throw Error('parse')
  })) as Checkout
  if (!matches(env, row, c)) throw Error('checkout')
  if (c.status === 'completed') {
    if (!(await accept(env, row, c))) throw Error('payment')
  } else if (c.status === 'expired') {
    await env.DB.prepare(
      "UPDATE orders SET state='expired',url=NULL WHERE id=? AND state IN ('pending','creating')",
    )
      .bind(row.id)
      .run()
  } else if (create) {
    if (!c.checkout_url) throw Error('missing')
    const url = new URL(c.checkout_url)
    if (
      url.protocol !== 'https:' ||
      !(url.hostname === 'creem.io' || url.hostname.endsWith('.creem.io')) ||
      url.username ||
      url.password ||
      url.port ||
      c.status !== 'pending'
    )
      throw Error('url')
    await env.DB.prepare(
      "UPDATE orders SET checkout=?,url=?,state='pending',checked=? WHERE id=? AND state='creating'",
    )
      .bind(c.id, url.href, timestamp(), row.id)
      .run()
      .catch(() => {
        throw Error('persist')
      })
  }
}

async function scopedOrder(
  env: Env,
  owner: string,
  batch: string,
  create: boolean,
  siteBase: string,
) {
  if (!product(env, { batch }).id) return { state: 'paused' }
  const db = env.DB,
    now = timestamp()
  const find = () =>
    db
      .prepare(
        'SELECT * FROM orders WHERE owner=? AND batch=? ORDER BY created DESC, rowid DESC LIMIT 1',
      )
      .bind(owner, batch)
      .first<Row>()
  let row = await find()
  if (row?.state === 'paid' && row.expires! <= now) {
    await db
      .prepare("UPDATE orders SET state='expired' WHERE id=? AND state='paid' AND expires<=?")
      .bind(row.id, now)
      .run()
    row = await find()
  }
  if (create && (!row || row.state === 'expired' || row.state === 'revoked')) {
    if (env.CHECKOUT_ENABLED !== 'true') return { state: 'paused' }
    // The unique partial index serializes simultaneous starts across tabs.
    await db
      .prepare(
        `INSERT OR IGNORE INTO orders(id,owner,batch,created,state) VALUES(?,?,?,?,'creating')`,
      )
      .bind(crypto.randomUUID(), owner, batch, now)
      .run()
    row = await find()
  }
  if (!row) return { state: 'new' }
  const creating = row.state === 'creating'
  if (creating && create && env.CHECKOUT_ENABLED !== 'true') return { state: 'paused' }
  if ((creating && create) || (row.state === 'pending' && now - row.checked >= 8000)) {
    const lock = await db
      .prepare(
        creating
          ? "UPDATE orders SET lease=? WHERE id=? AND state='creating' AND lease<?"
          : "UPDATE orders SET checked=? WHERE id=? AND state='pending' AND checked<=?",
      )
      .bind(creating ? now + 20000 : now, row.id, creating ? now : now - 8000)
      .run()
    if (lock.meta.changes) await provider(env, row, siteBase)
    row = await find()
    if (!row && batch === monthKey) return { state: 'settled' }
    if (!row) throw Error('persist')
  }
  return {
    state: row.state,
    reference: row.id,
    expires: row.expires,
    url: row.state === 'pending' && env.CHECKOUT_ENABLED === 'true' ? row.url : undefined,
  }
}

// The pricing page has no file or tool. Use the same session-wide entitlement
// and order key as checkouts inside the tools.
export async function dayOrder(env: Env, owner: string, create: boolean, siteBase: string) {
  if (env.CREEM_MONTH_PRODUCT_ID) {
    const monthly = await monthlyOrder(env, owner, false, siteBase)
    if (monthly.state === 'paid') return monthly
  }
  return { ...(await scopedOrder(env, owner, passKey, create, siteBase)), plan: 'day' }
}

export async function order(
  env: Env,
  owner: string,
  batch: string,
  create: boolean,
  siteBase: string,
  tool: ToolId = 'csv',
  plan: Plan = 'single',
) {
  if (env.CREEM_MONTH_PRODUCT_ID || plan === 'month') {
    const monthly = await monthlyOrder(env, owner, plan === 'month' && create, siteBase)
    if (plan === 'month' || monthly.state === 'paid') return monthly
  }
  const legacy = tool === 'csv' ? batch : tool + ':' + batch
  const single = 'v2:' + tool + ':' + batch
  // A confirmed grant takes precedence over any pending checkout, even across tabs.
  const active = await env.DB.prepare(
    `SELECT batch,id,expires FROM orders WHERE owner=? AND batch IN (?,?,?)
      AND state='paid' AND expires>? ORDER BY (batch=?) DESC LIMIT 1`,
  )
    .bind(owner, legacy, single, passKey, timestamp(), passKey)
    .first<Pick<Row, 'batch' | 'id' | 'expires'>>()
  if (active)
    return {
      state: 'paid',
      reference: active.id,
      expires: active.expires,
      plan: active.batch === passKey ? 'day' : 'single',
      url: undefined,
    }

  // Check a pending pass even on a fresh tool, in case its webhook was delayed.
  const pass = await scopedOrder(env, owner, passKey, plan === 'day' && create, siteBase)
  if (plan === 'day' || pass.state === 'paid') return { ...pass, plan: 'day' }
  return { ...(await scopedOrder(env, owner, single, create, siteBase)), plan: 'single' }
}

export async function monthlyOrder(env: Env, owner: string, create: boolean, siteBase: string) {
  if (!env.CREEM_MONTH_PRODUCT_ID) return { plan: 'month', state: 'paused', url: undefined }
  const member = await membership(env, owner)
  if (member && member.state !== 'expired') return member
  const monthly = await scopedOrder(env, owner, monthKey, create, siteBase)
  if (member && monthly.state === 'new') return member
  if (monthly.state === 'settled') {
    const recovered = await membership(env, owner)
    if (!recovered) throw Error('payment')
    return recovered
  }
  return { ...monthly, plan: 'month' }
}
