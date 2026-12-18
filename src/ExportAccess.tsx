import { track } from './usage'
import { useContext, useEffect, useRef, useState } from 'react'
import { Download, X } from 'lucide-react'
import { allowance, localBatch } from './batches'
import { dispatchFile, registerDownloads, type Delivery } from './download'
import { Checkout, request, VerifyExport } from './Checkout'
import { checkoutTest } from './mode'
import { toolFor, monthlyAllowance } from './offers'
import { locale, tr, route } from './i18n'
import { currentUsage, type Usage } from './allowance'

type Pending = { job: Delivery; batch: Awaited<ReturnType<typeof localBatch>> }
function Confirm({ job, close }: { job: Delivery; close: () => void }) {
  const verify = useContext(VerifyExport)
  const [pending, busy] = useState(false)
  const [failed, fail] = useState(false)
  return (
    <div className="exportConfirm">
      <button
        className="btn"
        disabled={pending}
        onClick={async () => {
          busy(true)
          try {
            if (await verify?.()) {
              dispatchFile(job)
              close()
            }
          } catch {
            fail(true)
          } finally {
            busy(false)
          }
        }}
      >
        <Download size={16} />
        {tr('Download')}
      </button>
      {failed && <p role="alert">{tr('Download failed. Try again.')}</p>}
    </div>
  )
}

export default function ExportAccess({ slug }: { slug: string }) {
  const tool = toolFor(slug)!
  const [usage, show] = useState<Usage>()
  const [pending, open] = useState<Pending>()
  const [message, notice] = useState('')
  const [failure, fail] = useState<Delivery>()
  const [busy, wait] = useState(false)
  const [pass, setPass] = useState<number>()
  const queue = useRef(Promise.resolve())
  const dialog = useRef<HTMLDialogElement>(null)
  const retry = useRef<(job: Delivery) => Promise<void>>(undefined)
  useEffect(() => {
    if (checkoutTest) return registerDownloads(async (job) => dispatchFile(job))
    let alive = true
    const channel =
      typeof BroadcastChannel === 'function' ? new BroadcastChannel('yepmix-quota') : null
    const refresh = () =>
      allowance()
        .then(({ state }) => {
          if (alive) {
            show(state)
            setPass((until) => (until && until > Date.now() ? until : undefined))
          }
        })
        .catch(() => {})
    void refresh()
    if (channel) channel.onmessage = refresh
    window.addEventListener('focus', refresh)
    const timer = setInterval(refresh, 60000)
    const process = async (job: Delivery) => {
      const result = job.result
      const valid = () => alive && (!result || result.valid())
      if (!valid()) return
      track('tool_start')
      track('result_ready')
      const deliver = () => {
        // Throw inside the IndexedDB transaction so a stale run cannot spend a use.
        if (!valid()) throw Error('Cancelled')
        if (!result) dispatchFile(job)
      }
      wait(true)
      fail(undefined)
      notice('')
      try {
        const batch = await localBatch(
          job.file ?? job.blob,
          job.sep ?? '',
          job.column ?? 0,
          tool === 'csv' ? undefined : tool + '-v1',
          result?.legacy,
        )
        const prior = await allowance(batch.id)
        if (!valid()) return
        if (prior.action !== 'repeat') {
          const status = await request('access', batch.id, tool, 'single')
          if (!valid()) return
          if (status.state === 'paid' && status.expires && status.expires > Date.now()) {
            if (status.plan === 'single') void batch.remember(status.expires).catch(() => {})
            else setPass(status.expires)
            track('paid_access', status.plan)
            deliver()
            result?.update('open')
            notice(tr('Result unlocked'))
            return
          }
          setPass(undefined)
        }
        const { state, action } = await allowance(batch.id, deliver)
        if (!alive) return
        show(state)
        if (action === 'checkout') {
          track('paywall')
          if (result && !result.interactive) result.update('locked')
          else if (valid()) open({ job, batch })
        } else {
          if (action === 'free') track('free_unlock')
          else if (result) track('repeat')
          result?.update('open')
          notice(
            tr(
              action === 'repeat'
                ? 'Same batch · No credit used'
                : result
                  ? 'Result unlocked'
                  : 'Download started',
            ),
          )
          channel?.postMessage('refresh')
        }
      } catch {
        if (valid()) track('access_error')
        if (result) result.update('failed')
        else if (alive) fail(job)
      } finally {
        if (alive) wait(false)
      }
    }
    const run = (job: Delivery) => {
      queue.current = queue.current.then(
        () => process(job),
        () => process(job),
      )
      return queue.current
    }
    retry.current = run
    const remove = registerDownloads(run)
    return () => {
      alive = false
      remove()
      channel?.close()
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [tool])
  useEffect(() => {
    if ((pending || failure) && !dialog.current?.open) dialog.current?.showModal()
  }, [pending, failure])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => notice(''), 4000)
    return () => clearTimeout(timer)
  }, [message])
  const close = () => {
    open(undefined)
    fail(undefined)
  }
  if (checkoutTest) return null
  const state = usage ?? currentUsage(undefined, Date.now())
  const reset = new Date(state.reset).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
  const remaining = monthlyAllowance - state.used
  const single =
    (slug.endsWith('-calculator') && slug !== 'inventory-reorder-calculator') ||
    slug === 'currency-converter'
  return (
    <>
      <div className="exportMeter">
        <strong>
          {pass
            ? tr('All tools unlocked')
            : usage
              ? tr('Free results left') + ' · ' + remaining + ' / ' + monthlyAllowance
              : tr('3 free full results per month')}
        </strong>
        <span>
          {pass
            ? new Date(pass).toLocaleString(locale)
            : usage
              ? tr('All tools') + ' · ' + tr('Resets') + ' ' + reset
              : tr('All tools')}
        </span>
        <a href={route('/pricing')} target="_blank" rel="noopener">
          {tr('Pricing')} ↗
        </a>
        {!pass && (
          <small className="usageNote">
            {single
              ? tr('Single calculations are free. Only batch results count.')
              : remaining
                ? tr('A new full result uses 1 free credit automatically. Samples are free.')
                : tr('Preview for free. Unlock a full result only if you need it.')}
          </small>
        )}
      </div>
      {(busy || message) && (
        <div className="exportToast" role="status">
          {busy ? tr('Checking access…') : message}
          {!busy && usage && !pass ? ' · ' + tr('Free results left') + ' ' + remaining : ''}
        </div>
      )}
      {(pending || failure) && (
        <dialog className="exportPay" ref={dialog} aria-labelledby="payTitle" onCancel={close}>
          <header>
            <h2 id="payTitle">
              {tr(failure ? 'Could not check access' : 'No free results left this month')}
            </h2>
            <button aria-label={tr('Close')} onClick={close}>
              <X size={19} />
            </button>
          </header>
          {failure ? (
            <>
              <p>
                {tr(
                  'Check your connection and enable browser storage. Your preview is still here.',
                )}
              </p>
              <button className="btn" onClick={() => void retry.current?.(failure)}>
                {tr('Check again')}
              </button>
            </>
          ) : (
            pending && (
              <>
                <p>
                  {tr('Resets')} {reset} ·{' '}
                  {tr('Keep this preview open. Payment unlocks the full result.')}
                </p>
                <Checkout
                  tool={tool}
                  file={pending.job.blob}
                  column={0}
                  count={1}
                  sep=""
                  resolved={pending.batch}
                  onGranted={
                    pending.job.result
                      ? (expires, plan) => {
                          if (plan !== 'single') setPass(expires)
                          pending.job.result?.update('open')
                          notice(tr('Result unlocked'))
                          close()
                        }
                      : undefined
                  }
                  accepted
                >
                  {!pending.job.result && <Confirm job={pending.job} close={close} />}
                </Checkout>
              </>
            )
          )}
          <button className="link" onClick={close}>
            {tr('Back to preview')}
          </button>
        </dialog>
      )}
    </>
  )
}
