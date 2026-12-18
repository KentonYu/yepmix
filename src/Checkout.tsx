import { track } from './usage'
import { ProLinks, ProTerms, proStatus, type ProResult } from './ProAccount'
import { checkoutTest as isTest, price } from './mode'
import { offers, isLegacy, type Plan, type ToolId } from './offers'
import { locale, tr } from './i18n'
import { createContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, Download, ExternalLink, LockKeyhole, RefreshCw } from 'lucide-react'
import { localBatch } from './batches'

type Result = ProResult & {
  state: 'new' | 'expired' | 'creating' | 'pending' | 'paid' | 'revoked' | 'paused'
  plan: Plan
  reference?: string
  expires?: number
  url?: string
}
type Batch = Awaited<ReturnType<typeof localBatch>>
export const VerifyExport = createContext<null | (() => Promise<boolean | undefined>)>(null)
type Props = {
  resolved?: Batch
  file: Blob
  tool?: ToolId
  children?: ReactNode
  column: number
  sep: string
  count: number
  zip?: Blob
  large?: boolean
  accepted: boolean
  onGranted?: (expires:number,plan:Plan)=>void
  onDownload?: () => void
}

export async function request(
  action: 'start' | 'status' | 'access',
  batch: string,
  tool: ToolId,
  plan: Plan,
): Promise<Result> {
  const response = await fetch('/api/payments/' + action, {
    method: 'POST',
    headers: { 'X-YepMix-Language': locale, 'Content-Type': 'application/json' },
    body: JSON.stringify({ batch, tool, plan }),
    signal: AbortSignal.timeout(20000),
    cache: 'no-store',
    redirect: 'error',
  })
  if (!response.ok) throw Error('unavailable')
  return response.json()
}

export function Checkout({
  resolved,
  file,
  column,
  sep,
  count,
  zip,
  large,
  accepted,
  onDownload,
  onGranted,
  tool = 'csv',
  children,
}: Props) {
  const [plan, setPlan] = useState<Plan>('single')
  const [result, setResult] = useState<Result>()
  const [batch, setBatch] = useState<Batch>()
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [started, setStarted] = useState(0)
  const [retry, setRetry] = useState(0)
  const [downloaded, setDownloaded] = useState(false)
  const lock = useRef(false)
  const alive = useRef(true)
  const state = result?.state
  const paid = state === 'paid'
  const waiting = state === 'pending' || state === 'creating'

  async function sync(
    current: Batch,
    action: 'start' | 'status',
    download = false,
    popup?: Window | null,
    selected: Plan = plan,
  ) {
    if (lock.current) return
    lock.current = true
    if (action === 'start') track('checkout', selected)
    const manual = action === 'start' || download
    if (manual) setWorking(true)
    try {
      const next = await request(action, current.id, tool, selected)
      if (!alive.current) {
        popup?.close()
        return
      }
      setResult(next)
      setMessage('')
      if (next.state === 'paid' && next.expires && next.expires > Date.now()) {
        onGranted?.(next.expires,next.plan)
        if (next.plan === 'single') void current.remember(next.expires).catch(() => {})
        if (download && zip) {
          const a = document.createElement('a')
          const url = URL.createObjectURL(zip)
          a.href = url
          a.download = 'yepmix-split.zip'
          a.click()
          setTimeout(() => URL.revokeObjectURL(url), 60000)
          setDownloaded(true)
          onDownload?.()
        }
      }
      if (popup && !popup.closed && next.url) popup.location.replace(next.url)
      else popup?.close()
      return next.state === 'paid' && !!next.expires && next.expires > Date.now()
    } catch {
      if (action === 'start') track('checkout_error', selected)
      popup?.close()
      if (alive.current)
        setMessage(
          tr('Could not confirm your order. Check your connection and try again in this browser.'),
        )
    } finally {
      lock.current = false
      if (alive.current) setWorking(false)
    }
  }

  useEffect(() => {
    alive.current = true
    let ignore = false
    setMessage('')
    ;(resolved
      ? Promise.resolve(resolved)
      : localBatch(file, sep, column, tool === 'csv' ? undefined : tool + '-v1')
    )
      .then((current) => {
        if (ignore) return
        setBatch(current)
        setStarted(Date.now())
        void sync(current, 'status')
      })
      .catch(() => {
        if (!ignore) setMessage(tr('Enable browser storage to recover your order before you pay.'))
      })
    return () => {
      ignore = true
      alive.current = false
    }
  }, [file, sep, column, tool, retry, resolved])

  useEffect(() => {
    if (state !== 'pending' || !batch || !started) return
    const refresh = () => {
      if (Date.now() - started >= 60000) {
        setStarted(0)
        return
      }
      if (!document.hidden) void sync(batch, 'status')
    }
    const timer = setInterval(refresh, 3000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [state, batch, started, plan])

  function selectPlan(next: Plan) {
    if (!batch || lock.current || next === plan) return
    setResult(undefined)
    setPlan(next)
    setStarted(Date.now())
    void sync(batch, 'status', false, undefined, next)
  }

  function check() {
    if (!batch) {
      setRetry((v) => v + 1)
      return
    }
    setStarted(Date.now())
    void sync(batch, 'status')
  }
  function start() {
    if (!batch || lock.current || !accepted) return
    const popup = window.open('about:blank', '_blank')
    if (popup) {
      popup.opener = null
      popup.document.title = 'YepMix'
      popup.document.body.textContent = tr('Opening secure checkout…')
    }
    setStarted(Date.now())
    void sync(batch, 'start', false, popup)
  }
  return (
    <>
      <section className="checkout" aria-label={tr('Batch checkout')}>
        {!paid && batch && (
          <div className="plans" role="radiogroup" aria-label={tr('Pricing')}>
            {(['single', 'day', 'month'] as const).map((option) => (
              <label key={option}>
                <input
                  type="radio"
                  name="checkout-plan"
                  checked={plan === option}
                  disabled={working}
                  onChange={() => selectPlan(option)}
                />
                {option === 'month' ? 'Pro' : tr(option === 'day' ? '24-hour pass' : 'One batch')}
                <b>
                  {price(option)}
                  {option === 'month' && tr('/month')}
                </b>
              </label>
            ))}
          </div>
        )}
        {!paid && plan === 'month' && <ProTerms />}
        <div className="purchase">
          <div aria-live="polite">
            <strong>
              {paid ? <CheckCircle2 size={20} /> : <LockKeyhole size={18} />}
              {paid
                ? tr(zip ? 'Your ZIP is ready' : 'Downloads unlocked')
                : waiting
                  ? started
                    ? tr('Waiting for payment')
                    : tr('Still confirming payment')
                  : state === 'revoked'
                    ? tr('Access withdrawn')
                    : state === 'paused'
                      ? tr('Checkout is paused')
                      : plan === 'day'
                        ? tr('24-hour pass') + ' · ' + price('day')
                        : !isTest || !isLegacy(tool)
                          ? tr(plan === 'month' ? 'YepMix Pro' : 'One batch') + ' · ' + price(plan)
                          : tr('Unlock') +
                            ' ' +
                            count +
                            ' ' +
                            tr(offers[tool].unit) +
                            ' · ' +
                            price(plan)}
            </strong>
            <p>
              {result?.plan === 'month' && result.renewal
                ? proStatus(result)
                : paid && result?.plan === 'day' && result.expires
                  ? tr('All tools unlocked in this browser until') +
                    ' ' +
                    new Date(result.expires).toLocaleString(locale)
                  : paid
                    ? tr(
                        'Payment confirmed. Reopen this result in this browser for 24 hours.',
                      )
                    : waiting
                      ? tr('Finish checkout in the Creem tab. If it closed, resume the same order.')
                      : state === 'revoked'
                        ? tr('This payment was refunded or disputed.')
                        : state === 'paused'
                          ? tr('New payments are unavailable. Check again later.')
                          : state === 'expired'
                            ? tr('The previous order expired. A new checkout is required.')
                            : plan === 'month'
                              ? isTest
                                ? tr('Test checkout · No real charges')
                                : tr('Creem · Email sign-in, invoices and cancellation')
                              : plan === 'day'
                                ? tr(
                                    'All tools and batches in this browser for 24 hours. No automatic renewal.',
                                  )
                                : tr(
                                    zip
                                      ? 'One payment for this ZIP. No subscription. Your file stays in your browser.'
                                      : 'One payment unlocks all formats for this batch. Files stay in your browser.',
                                  )}
            </p>
          </div>
          <div className="payActions">
            {paid && batch ? (
              !zip ? null : (
                <button
                  className="btn primary"
                  disabled={!accepted || working}
                  onClick={() => void sync(batch, 'status', true)}
                >
                  <Download />
                  {downloaded ? tr('Download again') : tr('Download ZIP')}
                </button>
              )
            ) : waiting && result?.url && accepted ? (
              <a className="btn primary" href={result.url} target="_blank" rel="noreferrer">
                {tr('Resume checkout')} <ExternalLink size={16} />
              </a>
            ) : (
              (state === 'new' ||
                state === 'expired' ||
                state === 'creating' ||
                state === 'revoked') && (
                <button className="btn primary" disabled={!accepted || working} onClick={start}>
                  {working
                    ? tr('Opening checkout…')
                    : state === 'creating'
                      ? tr('Resume checkout')
                      : isTest
                        ? (plan === 'month' ? tr('Test subscription') : tr('Test payment')) +
                          ' · ' +
                          price(plan) +
                          (plan === 'month' ? tr('/month') : '')
                        : plan === 'month'
                          ? tr('Subscribe') + ' · ' + price(plan) + tr('/month')
                          : tr('Pay') + ' ' + price(plan)}{' '}
                  <ExternalLink size={16} />
                </button>
              )
            )}
            {(waiting || message || state === 'paused') && (
              <button className="link" disabled={working} onClick={check}>
                <RefreshCw size={14} />
                {tr('Check again')}
              </button>
            )}
          </div>
        </div>
        {(!paid || result?.plan === 'month') && (
          <ProLinks onChange={check} active={paid && result?.plan === 'month'} />
        )}
        {message && (
          <p className="payError" role="alert">
            {message}
          </p>
        )}
        {!result && !message && <p>{tr('Checking for an existing order…')}</p>}
        {result?.reference && (
          <p className="reference">
            {tr('Order reference ·')} {result.reference}
          </p>
        )}
        {!paid && plan === 'day' && (
          <p className="recovery">
            {tr('Keep cookies enabled. Clearing them removes access to your pass.')}
          </p>
        )}
        {!paid && plan === 'single' && state !== 'revoked' && (
          <p className="recovery">
            {tr(
              zip && !large
                ? 'Keep this tab open. To restore a purchase, reselect the same file, delimiter and column here. Changing any of them starts a different batch.'
                : 'Keep this tab open. Use the same files and settings in this browser to reopen the result for 24 hours.',
            )}
          </p>
        )}
      </section>
      {paid && batch && children && (
        <VerifyExport.Provider value={() => sync(batch, 'status', true)}>
          {children}
        </VerifyExport.Provider>
      )}
    </>
  )
}
