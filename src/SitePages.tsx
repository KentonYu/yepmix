import { useState, useEffect } from 'react'
import { PlanPicker } from './PlanPicker'
import { ArrowUpRight, Clock3, Files, FolderOpen, Mail, Sparkles } from 'lucide-react'
import { route, tr } from './i18n'
import { checkoutTest, price } from './mode'
import './sitePages.css'

export const supportEmail = 'support@yepmix.com'
export const sitePages = {
  '/pricing': {
    title: tr('Pricing'),
    description: tr(
      'Compare free downloads, one-time purchases and monthly access to YepMix batch tools.',
    ),
  },
  '/terms': {
    title: tr('Terms of Service'),
    description: tr(
      'These terms cover the use of YepMix browser tools and the purchase of digital exports and subscriptions.',
    ),
  },
  '/refunds': {
    title: tr('Refund policy'),
    description: tr(
      'How to report a billing problem, request a refund or stop a subscription from renewing.',
    ),
  },
  '/contact': {
    title: tr('Contact support'),
    description: tr('Email YepMix for help with a tool, a download, billing or a privacy request.'),
  },
}

export function SupportEmail() {
  return (
    <a className="supportEmail" href={'mailto:' + supportEmail}>
      <Mail size={17} aria-hidden="true" />
      {supportEmail}
    </a>
  )
}

export function SupportLinks() {
  return (
    <p className="supportLinks">
      <a href={route('/contact')}>{tr('Contact support')}</a>
      <SupportEmail />
    </p>
  )
}

function Cancellation() {
  return (
    <>
      <h2>{tr('Cancel a subscription')}</h2>
      <p>
        {tr(
          'Sign in to the Creem customer portal with your purchase email and cancel before the next billing date. You keep Pro until the paid period ends. Cancellation stops future renewals and does not automatically refund earlier payments.',
        )}
      </p>
      <p>
        <a href="https://creem.io/portal/login">
          {tr('Creem customer portal')} <ArrowUpRight aria-hidden="true" size={14} />
        </a>
      </p>
    </>
  )
}

export function PaymentPrivacy() {
  return (
    <>
      <h2>{tr('Payment and access')}</h2>
      <p>
        {tr(
          'This browser stores your monthly count and repeat downloads. To check access, we send the tool, plan and a random batch ID. We never send file names, contents or fingerprints.',
        )}
      </p>
      <p>
        {tr(
          'Creem collects billing and payment details. YepMix uses order and customer IDs, amounts, status and timestamps to verify access, handle refunds and keep required records. We do not receive your full card number.',
        )}
      </p>
      <p>
        {tr(
          'For purchases, a browser cookie and a random batch ID link your session to the order. The file fingerprint stays on your device. Clearing site data can remove access to one-time purchases.',
        )}
      </p>
      <p>
        {tr(
          'For Pro, we store subscription identifiers, billing status and a hash of your purchase email and license key for recovery.',
        )}
      </p>
      <p>
        <a href="https://www.creem.io/privacy">Creem · {tr('privacy policy')}</a>
      </p>
    </>
  )
}

const tiers = [
  {
    icon: FolderOpen,
    name: tr('Free'),
    amount: '$0',
    text: tr(
      '3 free export batches each month, shared across all tools in this browser. No account required.',
    ),
  },
  {
    action: 'single' as const,
    icon: Files,
    name: tr('One batch'),
    amount: price(),
    text: tr(
      'Preview for free. Pay at export for one batch above the free limit. Download it again for 24 hours with the same files and settings.',
    ),
  },
  {
    action: 'day' as const,
    icon: Clock3,
    name: tr('24-hour pass'),
    amount: price('day'),
    text: tr(
      'Unlimited batches across all tools in this browser. Starts at payment and ends after 24 hours. No renewal.',
    ),
  },
  {
    icon: Sparkles,
    name: 'YepMix Pro',
    amount: price('month'),
    interval: tr('/month'),
    text: tr('Use all tools across browsers. Renews monthly until you cancel in Creem.'),
  },
]

function Pricing() {
  const [picker, setPicker] = useState<'day' | 'single'>()
  useEffect(() => {
    const follow = () => {
      if (location.hash === '#day-pass') setPicker('day')
      else if (location.hash === '#one-batch') setPicker('single')
      else setPicker(undefined)
    }
    follow()
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  function close() {
    if (['#one-batch', '#day-pass'].includes(location.hash))
      history.replaceState(history.state, '', location.pathname + location.search)
    setPicker(undefined)
  }
  return (
    <main className="product plansPage">
      <h1>{tr('Pricing')}</h1>
      <p className="intro">
        {checkoutTest
          ? tr('Test checkout · No real charges')
          : tr(
              'Previews, calculations, samples and templates are always free. Only result downloads count.',
            )}
      </p>
      <section>
        <h2>{tr('Prices in USD')}</h2>
        <div className="tierGrid">
          {tiers.map(({ name, icon: Icon, amount, interval, text, action }) => (
            <article key={name}>
              <h3>
                <Icon size={20} aria-hidden="true" />
                {name}
              </h3>
              <div className="tierPrice">
                {amount}
                {interval && <small>{interval}</small>}
              </div>
              <p>{text}</p>
              <a
                className="tierLink"
                href={
                  action
                    ? action === 'day'
                      ? '#day-pass'
                      : '#one-batch'
                    : interval
                      ? route('/help#pro')
                      : route('/')
                }
                onClick={(e) => {
                  if (!action || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  setPicker(action)
                }}
                aria-haspopup={action ? 'dialog' : undefined}
              >
                {action === 'day'
                  ? tr('Get a 24-hour pass')
                  : action === 'single'
                    ? tr('Start a batch')
                    : interval
                      ? tr('Get or manage Pro')
                      : tr('All tools')}{' '}
                <span aria-hidden="true">→</span>
              </a>
            </article>
          ))}
        </div>
      </section>
      {picker && <PlanPicker day={picker === 'day'} close={close} />}
      <noscript>
        <p id="day-pass">{tr('Enable JavaScript to buy a pass or process files.')}</p>
      </noscript>
      <section className="planDetails" id="one-batch">
        <div>
          <h2>{tr('Free allowance')}</h2>
          <p id="tools">
            {tr(
              'Your browser shares 3 free batches across all tools. The allowance resets at midnight on the first day of each month, local time.',
            )}
          </p>
          <p>
            {tr(
              'One ZIP counts as one batch. Download the same results in any format within 24 hours without using another batch.',
            )}
          </p>
          <p>
            {tr(
              'New input or different processing settings start a new batch. We never charge automatically when your free batches run out.',
            )}
          </p>
        </div>
        <div>
          <h2>{tr('Payment and access')}</h2>
          <p>
            {tr(
              'Creem handles checkout as the merchant of record and shows the total, including any applicable taxes, before you pay. Access starts after payment confirmation. No physical goods are shipped.',
            )}
          </p>
          <p>
            {tr(
              'Single batches and day passes are one-time purchases tied to your browser. Clearing cookies can remove access. Restore Pro in another browser using your purchase email and license key.',
            )}
          </p>
          <div className="planLinks">
            <a href={route('/refunds')}>{tr('Refund policy')}</a>
            <a href={route('/terms')}>{tr('Terms of Service')}</a>
            <a href={route('/contact')}>{tr('Contact support')}</a>
          </div>
        </div>
      </section>
    </main>
  )
}

export function SitePage({ path }: { path: keyof typeof sitePages }) {
  if (path === '/pricing') return <Pricing />
  const page = sitePages[path]
  return (
    <main className="product info">
      <h1>{page.title}</h1>
      <p className="intro">{page.description}</p>
      {path === '/contact' ? (
        <>
          <SupportEmail />
          <h2>{tr('What to include')}</h2>
          <p>
            {tr(
              'Tell us which tool you used, your browser and what happened. For billing, include the order ID from your receipt. For privacy requests, describe the information you want to access, correct or delete.',
            )}
          </p>
          <h2>{tr('Keep your data private')}</h2>
          <p>
            {tr(
              'Do not send original files, personal records, card numbers, passwords or license keys. Use made-up examples to reproduce a problem.',
            )}
          </p>
          <div className="planLinks">
            <a href={route('/help')}>{tr('Help')}</a>
            <a href={route('/refunds')}>{tr('Refund policy')}</a>
            <a href={route('/privacy')}>{tr('Privacy')}</a>
          </div>
        </>
      ) : (
        <>
          {checkoutTest && <p className="planNotice">{tr('Test checkout · No real charges')}</p>}
          {path === '/terms' ? (
            <>
              <h2>{tr('Using YepMix')}</h2>
              <p>
                {tr(
                  'By using YepMix you agree to these terms. Only process files you have permission to use. Do not use the tools for unlawful activity, interfere with the service or bypass paid access controls.',
                )}
              </p>
              <h2>{tr('Your files and results')}</h2>
              <p>
                {tr(
                  'You keep your rights to your files. Keep backups and check exports, calculations and redactions before relying on them or sharing them. Estimates are not financial, legal or tax advice. Features and technical limits may change. Your mandatory consumer rights still apply.',
                )}
              </p>
              <h2>{tr('Payment and access')}</h2>
              <p>
                {tr(
                  'Your browser shares 3 free batches across all tools. The allowance resets at midnight on the first day of each month, local time.',
                )}
              </p>
              <p>
                {tr(
                  'One ZIP counts as one batch. Download the same results in any format within 24 hours without using another batch.',
                )}
              </p>
              <p>
                {tr(
                  'Creem handles checkout as the merchant of record and shows the total, including any applicable taxes, before you pay. Access starts after payment confirmation. No physical goods are shipped.',
                )}
              </p>
              <p>
                {tr(
                  'One-time purchases do not renew. Pro renews automatically each month at the price shown at checkout until canceled. The plan details and limits shown at purchase apply to your order.',
                )}
              </p>
              <p>
                {tr(
                  'Single batches and day passes are one-time purchases tied to your browser. Clearing cookies can remove access. Restore Pro in another browser using your purchase email and license key.',
                )}
              </p>
              <div className="planLinks">
                <a href={route('/pricing')}>{tr('Pricing')}</a>
                <a href={route('/refunds')}>{tr('Refund policy')}</a>
                <a href={route('/privacy')}>{tr('Privacy')}</a>
              </div>
            </>
          ) : (
            <>
              <h2>{tr('Request a refund')}</h2>
              <p>
                {tr(
                  'If you were charged twice, paid without receiving access or could not use a purchased export due to a technical problem, email us promptly. Include your order ID, purchase date and a short description. We also review other requests individually.',
                )}
              </p>
              <SupportEmail />
              <p>
                {tr(
                  'Do not send original files, personal records, card numbers, passwords or license keys. Use made-up examples to reproduce a problem.',
                )}
              </p>
              <h2>{tr('How refunds work')}</h2>
              <p>
                {tr(
                  'We check the order and work with Creem to resolve the issue. Creem processes approved refunds to the original payment method. Timing depends on your payment provider. A refund ends the access granted by that payment. This policy does not limit statutory rights, including any applicable right of withdrawal.',
                )}
              </p>
            </>
          )}
          <Cancellation />
          {path === '/terms' && <SupportLinks />}
        </>
      )}
    </main>
  )
}
