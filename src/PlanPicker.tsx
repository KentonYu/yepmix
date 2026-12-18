import { track } from './usage'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Clock3, ExternalLink, Files, X } from 'lucide-react'
import { toolAt } from './catalog'
import { locale, route, tr } from './i18n'
import { offers, offerFor, toolSlugs } from './offers'
import { checkoutTest, price } from './mode'
import { proStatus, type ProResult } from './ProAccount'

type Access = ProResult & { plan: 'day' | 'month' }
function allowance(slug: string) {
  if (!checkoutTest) return tr('3 free full results per month')
  const id = offerFor(slug)!
  const { limit, unit } = offers[id]
  return (
    tr('Free allowance') + ' · ' + limit + ' ' + tr(id === 'excel' ? 'groups or row chunks' : unit)
  )
}
export function BatchHint({ slug }: { slug: string }) {
  const [selected, set] = useState(false)
  useEffect(() => set(new URLSearchParams(location.search).get('plan') === 'single'), [])
  if (!selected) return null
  return (
    <div className="batchHint">
      <Files size={19} aria-hidden="true" />
      <div>
        <strong>{allowance(slug)}</strong>
        <p>
          {tr('Preview for free. Unlock a full result only if you need it.')} {tr('One batch')} · {price()}
        </p>
      </div>
      <a href={route('/pricing')}>{tr('Pricing')} →</a>
    </div>
  )
}
function ToolList({ single }: { single: boolean }) {
  return (
    <div className="batchChoices">
      {(checkoutTest ? Object.values(offers).map((o) => o.slug) : Object.values(toolSlugs)).map(
        (slug) => (
          <a href={route('/' + slug) + (single ? '?plan=single' : '')} key={slug}>
            <span>
              {toolAt('/' + slug)!.name}
              {checkoutTest && single && <small>{allowance(slug)}</small>}
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        ),
      )}
    </div>
  )
}
function DayPass() {
  const [result, set] = useState<Access>()
  const [busy, wait] = useState(true),
    [error, fail] = useState(false)
  const request = useRef(0)
  const [opening, launch] = useState(false)
  async function check(start = false) {
    if (start) track('checkout', 'day')
    const id = ++request.current
    wait(true)
    fail(false)
    launch(start)
    try {
      const res = await fetch('/api/payments/day', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-YepMix-Language': locale },
        body: JSON.stringify({ action: start ? 'start' : 'status' }),
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) throw Error()
      const data: Access = await res.json()
      if (request.current !== id) return
      set(data)
      if (start && data.state === 'pending' && data.url) window.location.assign(data.url)
    } catch {
      if (start) track('checkout_error', 'day')
      if (request.current === id) fail(true)
    } finally {
      if (request.current === id) wait(false)
    }
  }
  useEffect(() => {
    void check()
    const resume = (e: PageTransitionEvent) => {
      if (e.persisted) void check()
    }
    window.addEventListener('pageshow', resume)
    return () => {
      request.current++
      window.removeEventListener('pageshow', resume)
    }
  }, [])
  if (result?.state === 'paid')
    return (
      <>
        <p className="passGranted" role="status">
          <Check size={18} />
          {result.plan === 'month'
            ? proStatus(result)
            : tr('All tools unlocked in this browser until') +
              ' ' +
              new Date(result.expires!).toLocaleString(locale)}
        </p>
        <ToolList single={false} />
      </>
    )
  const pending = result?.state === 'pending' || result?.state === 'creating'
  const paused = result?.state === 'paused' || (result?.state === 'pending' && !result.url)
  return (
    <>
      <p>
        {tr(
          'One payment covers all tools in this browser. The 24 hours start when payment is confirmed. No automatic renewal.',
        )}
      </p>
      {checkoutTest && (
        <ul className="includedTools">
          {Object.values(offers).map(({ slug }) => (
            <li key={slug}>
              <Check size={16} aria-hidden="true" />
              {toolAt('/' + slug)!.name}
            </li>
          ))}
        </ul>
      )}
      {checkoutTest && <p>{tr('Test checkout · No real charges')}</p>}
      <div aria-live="polite">
        {error ? (
          <p role="alert">
            {tr(
              'Could not confirm your order. Check your connection and try again in this browser.',
            )}
          </p>
        ) : paused ? (
          <p>{tr('New payments are unavailable. Check again later.')}</p>
        ) : (
          <button className="btn" disabled={busy || !result} onClick={() => void check(true)}>
            {busy
              ? tr(opening ? 'Opening checkout…' : 'Checking for an existing order…')
              : tr(
                  pending ? 'Resume checkout' : checkoutTest ? 'Test payment' : 'Continue to Creem',
                ) +
                ' · ' +
                price('day')}
            <ExternalLink size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {(error || paused || pending) && (
        <button className="link" disabled={busy} onClick={() => void check()}>
          {tr('Check again')}
        </button>
      )}
      <small>{tr('Keep cookies enabled. Clearing them removes access to your pass.')}</small>
      <a href={route('/help#pro')}>{tr('Restore Pro')} →</a>
    </>
  )
}
export function PlanPicker({ day, close }: { day: boolean; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const Icon = day ? Clock3 : Files
  useLayoutEffect(() => {
    const modal = ref.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  return (
    <dialog
      className="planPicker"
      ref={ref}
      aria-labelledby="pickerTitle"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>
        <header>
          <Icon size={20} aria-hidden="true" />
          <strong>
            {day ? tr('24-hour pass') : tr('One batch')} · {price(day ? 'day' : 'single')}
          </strong>
          <button onClick={close} aria-label={tr('Close')}>
            <X size={20} />
          </button>
        </header>
        <h2 id="pickerTitle">
          {day ? tr('All tools for 24 hours') : tr('Which tool do you need?')}
        </h2>
        {day ? (
          <DayPass />
        ) : (
          <>
            <p>
              {tr(
                'Choose a tool. After your free credits run out, you can preview the result before paying.',
              )}
            </p>
            <ToolList single />
          </>
        )}
      </div>
    </dialog>
  )
}
