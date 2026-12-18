import { track } from './usage'
import { useEffect, useState, useRef } from 'react'
import { locale, tr } from './i18n'
import { checkoutTest, price } from './mode'

export type ProResult = { state: string; renewal?: string; expires?: number; url?: string }
const monthlyPrice = price('month')
const portal = 'https://creem.io/portal/login'

export function proStatus(result: ProResult) {
  if (result.state === 'paid' && result.expires)
    return (
      'Pro · ' +
      tr(result.renewal === 'scheduled_cancel' ? 'Ends on' : 'Paid through') +
      ' ' +
      new Date(result.expires).toLocaleDateString(locale)
    )
  if (result.state === 'expired') return tr('Subscription ended')
  if (result.state === 'paused') return tr('Pro is inactive. Check billing in Creem.')
  if (result.state === 'pending') return tr('Waiting for payment')
  return ''
}
export function ProTerms() {
  return (
    <p className="proTerms">
      {tr('All tools and batches. Renews monthly until canceled in Creem.')}
    </p>
  )
}
async function account(
  action: string,
  credentials?: { email: string; license: string },
): Promise<ProResult> {
  const res = await fetch('/api/payments/pro', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-YepMix-Language': locale },
    body: JSON.stringify({ action, ...credentials }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  })
  if (!res.ok) throw Error('account')
  return res.json()
}

export function ProLinks({ active, onChange }: { active: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const email = useRef<HTMLInputElement>(null)
  const license = useRef<HTMLInputElement>(null)
  async function update() {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      if (active) await account('logout')
      else
        await account('restore', {
          email: email.current!.value.trim(),
          license: license.current!.value.trim(),
        })
      if (license.current) license.current.value = ''
      onChange()
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="proLinks">
      <a href={portal} target="_blank" rel="noreferrer">
        {tr('Creem · Email sign-in, invoices and cancellation')} ↗
      </a>
      {active ? (
        <button type="button" className="link" disabled={busy} onClick={update}>
          {tr('Sign out on this device')}
        </button>
      ) : (
        <details>
          <summary>{tr('Restore Pro')}</summary>
          <p>
            {tr('Sign in to Creem with your purchase email and copy your YepMix Pro license key.')}
          </p>
          <div className="restoreFields">
            <label>
              {tr('Purchase email')}
              <input ref={email} type="email" autoComplete="email" maxLength={254} />
            </label>
            <label>
              {tr('License key')}
              <input ref={license} type="password" autoComplete="off" maxLength={40} />
            </label>
            <button type="button" className="btn" disabled={busy} onClick={update}>
              {tr('Restore Pro')}
            </button>
          </div>
        </details>
      )}
      {error && (
        <p role="alert" className="payError">
          {tr('Could not verify your account. Check the email and key and try again.')}
        </p>
      )}
    </div>
  )
}

export function ProAccount() {
  const [result, setResult] = useState<ProResult>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  async function check(start = false) {
    if (start) track('checkout', 'month')
    const request = ++seq.current
    if (start) setBusy(true)
    try {
      const next = await account(start ? 'start' : 'status')
      if (request !== seq.current) return
      setResult(next)
      setError(false)
      if (start && next.state === 'pending' && next.url) window.location.assign(next.url)
    } catch {
      if (start) track('checkout_error', 'month')
      if (request === seq.current) setError(true)
    } finally {
      if (start) setBusy(false)
    }
  }
  useEffect(() => {
    void check()
    return () => {
      seq.current++
    }
  }, [])
  return (
    <section className="checkout" id="pro">
      <div className="purchase">
        <div>
          <strong>
            YepMix Pro · {monthlyPrice}
            {tr('/month')}
          </strong>
          <ProTerms />
          <p aria-live="polite">{result && proStatus(result)}</p>
        </div>
        {result && ['new', 'expired', 'creating', 'pending'].includes(result.state) && (
          <button className="btn" disabled={busy} onClick={() => void check(true)}>
            {tr(
              result.state === 'pending'
                ? 'Resume checkout'
                : checkoutTest
                  ? 'Test subscription'
                  : 'Subscribe',
            )}
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          {tr('Could not confirm your order. Check your connection and try again in this browser.')}
        </p>
      )}
      {(error || result?.state === 'pending' || result?.state === 'paused') && (
        <button className="link" disabled={busy} onClick={() => void check()}>
          {tr('Check again')}
        </button>
      )}
      <ProLinks active={!!result?.renewal} onChange={() => void check()} />
    </section>
  )
}
