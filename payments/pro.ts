import { purchase } from './usage.ts'
import { cents } from '../src/offers.ts'
import type { Checkout, Env } from './orders.ts'

export const monthKey = 'v3:month'
type Identity = string | { id: string; email?: string }
const id = (data?: Identity) => (typeof data === 'string' ? data : data?.id)
type Subscription = {
  id: string
  mode: string
  product: Identity
  customer: Identity
  status: string
  current_period_end_date: string
  last_transaction_id?: string
  last_transaction?: {
    id: string
    mode: string
    subscription: string
    status: string
    amount: number
    amount_paid: number
    currency: string
    refunded_amount?: number
    period_end: number
    order?: string
  }
}
type Member = {
  id: string
  order_id: string
  customer: string
  status: string
  paid_until: number
  checked: number
  revision: number
}
async function readCreem<T>(env: Env, path: string): Promise<T> {
  const api = env.CREEM_MODE === 'test' ? 'https://test-api.creem.io' : 'https://api.creem.io'
  const res = await fetch(api + '/v1/' + path, {
    method: 'GET',
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
    headers: { 'x-api-key': env.CREEM_API_KEY, 'User-Agent': 'YepMix-Checkout/1.0' },
  })
  if (!res.ok) throw Error('provider-' + res.status)
  return res.json() as Promise<T>
}

// The high-entropy key comes from the customer's Creem portal, never from an order number.
async function digest(email: string, license: string) {
  const data = new TextEncoder().encode(
    JSON.stringify(['pro-v1', email.trim().toLowerCase(), license.trim().toUpperCase()]),
  )
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}

async function snapshot(env: Env, subscription: string, customer: string) {
  const sub = await readCreem<Subscription>(
    env,
    'subscriptions?subscription_id=' + encodeURIComponent(subscription),
  )
  if (
    sub.id !== subscription ||
    sub.mode !== env.CREEM_MODE ||
    id(sub.product) !== env.CREEM_MONTH_PRODUCT_ID ||
    id(sub.customer) !== customer ||
    !sub.status
  )
    throw Error('payment')
  const tx = sub.last_transaction
  const end = Date.parse(sub.current_period_end_date)
  // An active flag by itself never extends access. Bound it by the actual paid invoice.
  const paid =
    tx &&
    tx.id &&
    (!sub.last_transaction_id || tx.id === sub.last_transaction_id) &&
    tx.mode === env.CREEM_MODE &&
    tx.subscription === sub.id &&
    tx.status === 'paid' &&
    tx.currency === 'USD' &&
    tx.amount === cents[env.CREEM_MODE].month &&
    tx.amount_paid === cents[env.CREEM_MODE].month &&
    !tx.refunded_amount &&
    Number.isFinite(end) &&
    Number.isSafeInteger(tx.period_end)
  const until = paid ? Math.min(end, tx!.period_end) : 0
  return {
    status: sub.status,
    until,
    payment: tx?.id || '',
    receipt: tx?.order ?? null,
    email: typeof sub.customer === 'object' ? sub.customer.email : undefined,
  }
}

export async function linkSubscription(env: Env, c: Checkout) {
  const subscription = id(c.subscription),
    customer = id(c.customer)
  const license = c.license_keys?.find(
    (k) =>
      k.mode === env.CREEM_MODE &&
      k.product_id === env.CREEM_MONTH_PRODUCT_ID &&
      ['active', 'inactive'].includes(k.status),
  )
  if (
    !subscription?.startsWith('sub_') ||
    !customer?.startsWith('cust_') ||
    !license ||
    !validKey(license.key)
  )
    return false
  const db = env.DB
  const existing = await db
    .prepare('SELECT id FROM pro_subscriptions WHERE order_id=?')
    .bind(c.request_id)
    .first<{ id: string }>()
  if (existing) return existing.id === subscription
  const s = await snapshot(env, subscription, customer)
  let email = typeof c.customer === 'object' ? c.customer.email : s.email
  if (!email) {
    const record = await readCreem<{ id: string; email: string; mode: string }>(
      env,
      'customers?customer_id=' + encodeURIComponent(customer),
    )
    if (record.id !== customer || record.mode !== env.CREEM_MODE) return false
    email = record.email
  }
  if (!email) return false
  const recovery = await digest(email, license.key)
  // Move the completed checkout out of the pending namespace. Replayed events
  // must never link a browser again after sign-out or overwrite a renewal.
  const changes = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO pro_subscriptions(id,order_id,customer,recovery,status,paid_until,payment,receipt,checked)
    SELECT ?,id,?,?,?,?,?,?,? FROM orders WHERE id=? AND state IN ('pending','creating')`,
      )
      .bind(
        subscription,
        customer,
        recovery,
        s.status,
        s.until,
        s.payment,
        s.receipt,
        Date.now(),
        c.request_id,
      ),
    db
      .prepare(
        `INSERT OR REPLACE INTO pro_devices(owner,subscription)
    SELECT o.owner,p.id FROM orders o JOIN pro_subscriptions p ON o.id=p.order_id
    WHERE o.id=? AND p.id=? AND o.state IN ('pending','creating')`,
      )
      .bind(c.request_id, subscription),
    db
      .prepare(
        `UPDATE orders SET state='paid', checkout=?,receipt=?,url=NULL,expires=?,batch='pro:'||id
    WHERE id=? AND state IN ('pending','creating') AND EXISTS(SELECT 1 FROM pro_subscriptions WHERE order_id=orders.id AND id=?)`,
      )
      .bind(c.id, c.order!.id, s.until, c.request_id, subscription),
  ])
  if (changes[2]?.meta?.changes === 1 && s.until > Date.now()) purchase(env, 'month')
  return !!(await db
    .prepare('SELECT id FROM pro_subscriptions WHERE id=? AND order_id=?')
    .bind(subscription, c.request_id)
    .first())
}

function validKey(key: unknown): key is string {
  return typeof key === 'string' && /^[A-Z0-9]{5}(-[A-Z0-9]{5}){4}$/i.test(key.trim())
}

export async function restore(env: Env, owner: string, email: unknown, license: unknown) {
  if (typeof email !== 'string' || !email.includes('@') || !validKey(license)) return false
  const member = await env.DB.prepare('SELECT * FROM pro_subscriptions WHERE recovery=?')
    .bind(await digest(email, license))
    .first<Member>()
  if (!member) return false
  await refresh(env, member)
  await env.DB.prepare('INSERT OR REPLACE INTO pro_devices(owner,subscription) VALUES(?,?)')
    .bind(owner, member.id)
    .run()
  return true
}

async function refresh(env: Env, member: Member) {
  const s = await snapshot(env, member.id, member.customer)
  await env.DB.prepare(
    `UPDATE pro_subscriptions SET status=?,paid_until=?,payment=?,receipt=?,checked=?,revision=revision+1
 WHERE id=? AND revision=?`,
  )
    .bind(s.status, s.until, s.payment, s.receipt, Date.now(), member.id, member.revision)
    .run()
}

// Re-read Creem instead of trusting event order. Invalidate before the network
// call so a concurrent poll cannot reinstate a canceled subscription.
export async function onSubscription(env: Env, sub: string) {
  await env.DB.prepare('UPDATE pro_subscriptions SET checked=0,revision=revision+1 WHERE id=?')
    .bind(sub)
    .run()
  const member = await env.DB.prepare('SELECT * FROM pro_subscriptions WHERE id=?')
    .bind(sub)
    .first<Member>()
  if (member) await refresh(env, member)
}

export async function membership(env: Env, owner: string) {
  const get = () =>
    env.DB.prepare(
      `SELECT p.*, EXISTS(SELECT 1 FROM events e
 WHERE e.kind IN ('dispute.created','refund.created') AND e.receipt IN (p.payment,p.receipt)) reversed
 FROM pro_devices d JOIN pro_subscriptions p ON p.id=d.subscription WHERE d.owner=?`,
    )
      .bind(owner)
      .first<Member & { reversed: number }>()
  let m = await get()
  if (!m) return
  if (Date.now() - m.checked >= 60000 || (m.paid_until > m.checked && m.paid_until <= Date.now())) {
    await refresh(env, m)
    m = await get()
    if (!m || !m.checked) throw Error('payment')
  }
  const active =
    ['active', 'scheduled_cancel'].includes(m.status) && m.paid_until > Date.now() && !m.reversed
  const terminal = ['canceled', 'expired'].includes(m.status)
  return {
    plan: 'month' as const,
    state: active ? 'paid' : terminal ? 'expired' : 'paused',
    expires: m.paid_until,
    reference: m.order_id,
    renewal: m.reversed ? 'revoked' : m.status,
    url: undefined,
  }
}
