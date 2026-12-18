import { toolFor, toolSlugs, isTool } from '../src/offers.ts'
import { pages, stages, type Stage } from '../src/usageEvents.ts'
import type { Env } from './orders.ts'

const allowedPages = new Set<string>([...pages, ...Object.values(toolSlugs)])
const allowedStages = new Set<string>(stages)
const plans = ['day', 'month', 'single']
const planEvents = new Set(['checkout', 'checkout_error', 'paid_access'])

function write(
  env: Env,
  stage: Stage | 'purchase',
  page: string,
  language: string,
  screen: string,
  plan: string,
) {
  try {
    env.USAGE?.writeDataPoint({ indexes: [page], blobs: [stage, page, language, screen, plan] })
  } catch {
    // Best effort only. Never log the request or interrupt an order.
  }
}

// Only the first verified payment transition can emit this event. No order or browser identifiers.
export function purchase(env: Env, product: string) {
  if (env.CREEM_MODE !== 'prod') return
  if (product === 'day' || product === 'month') write(env, 'purchase', 'all', '', '', product)
  else if (isTool(product)) write(env, 'purchase', toolSlugs[product], '', '', 'single')
}

const reply = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
export async function collect(req: Request, env: Env) {
  const h = req.headers
  if (env.CREEM_MODE !== 'prod' || !env.USAGE) return reply(404)
  if (
    req.method !== 'POST' ||
    h.get('origin') !== new URL(req.url).origin ||
    h.get('content-type') !== 'application/json' ||
    h.has('cookie') ||
    h.has('referer') ||
    h.has('authorization') ||
    new URL(req.url).search
  )
    return reply(403)
  if (h.get('dnt') === '1' || h.get('sec-gpc') === '1') return reply(204)
  if (!req.body || Number(h.get('content-length')) > 768) return reply(413)
  if (
    env.USAGE_LIMIT &&
    !(await env.USAGE_LIMIT.limit({ key: h.get('CF-Connecting-IP') || 'other' })).success
  )
    return reply(429)
  // Some HTTP/2 requests omit Content-Length. Bound the stream before decoding it.
  const reader = req.body.getReader()
  const raw = new Uint8Array(768)
  let size = 0
  let payload
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (size + value.byteLength > raw.byteLength) {
        void reader.cancel().catch(() => {})
        return reply(413)
      }
      raw.set(value, size)
      size += value.byteLength
    }
    payload = JSON.parse(new TextDecoder().decode(raw.subarray(0, size)))
  } catch {
    return reply(400)
  }
  if (!Array.isArray(payload) || payload.length !== 4) return reply(400)
  const [page, lang, screen, events] = payload
  if (
    !allowedPages.has(page) ||
    !['en', 'zh', 'de', 'es', 'fr', 'ja'].includes(lang) ||
    !['small', 'large'].includes(screen) ||
    !Array.isArray(events) ||
    !events.length ||
    events.length > stages.length
  )
    return reply(400)
  const seen = new Set()
  for (const item of events) {
    if (!Array.isArray(item) || item.length !== 2) return reply(400)
    const [stage, plan] = item
    if (
      !allowedStages.has(stage) ||
      seen.has(stage) ||
      (planEvents.has(stage) ? !plans.includes(plan) : plan !== '') ||
      (stage === 'search'
        ? page !== 'home'
        : stage !== 'view' &&
          !(page === 'pricing' && ['checkout', 'checkout_error'].includes(stage)) &&
          !toolFor(page))
    )
      return reply(400)
    seen.add(stage)
  }
  for (const [stage, plan] of events) write(env, stage, page, lang, screen, plan)
  return reply(204)
}
