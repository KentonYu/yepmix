import { ArrowUpRight, Check, Clock3, Files, FolderOpen, Mail, Sparkles } from 'lucide-react'
import { toolAt } from './catalog'
import { route, tr } from './i18n'
import { checkoutTest } from './mode'
import { offers, price } from './offers'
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
      'These terms cover the use of YepMix browser tools and the purchase of digital exports and subscriptions when available.',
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
          'When checkout is available, Creem will collect billing and payment details. YepMix will use order and customer IDs, amounts, status and timestamps to verify access, handle refunds and keep required records. We do not receive your full card number.',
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

export function CurrentPricing() {
  return (
    <>
      <p>
        {tr(
          'CSV downloads include up to three groups for free. Larger CSV batches are preview-only. The other tools currently have no paid limits. File and processing limits still apply.',
        )}
      </p>
      <p>
        <a href={route('/pricing')}>{tr('Planned prices in USD')} →</a>
      </p>
    </>
  )
}

const tiers = [
  {
    icon: FolderOpen,
    name: tr('Free'),
    amount: '$0',
    text: tr('Try every tool without an account. All built-in samples are free.'),
  },
  {
    icon: Files,
    name: tr('One batch'),
    amount: price('csv'),
    text: tr(
      'All export formats for one batch. Reopen the same files with the same settings in this browser for 24 hours.',
    ),
  },
  {
    icon: Clock3,
    name: tr('24-hour pass'),
    amount: price('csv', 'day'),
    text: tr(
      'Run multiple batches across all four tools in this browser for 24 hours. No renewal.',
    ),
  },
  {
    icon: Sparkles,
    name: 'YepMix Pro',
    amount: price('csv', 'month'),
    interval: tr('/month'),
    text: tr('Use all four tools across browsers. Renews monthly until you cancel in Creem.'),
  },
]

function Pricing() {
  return (
    <main className="product plansPage">
      <h1>{tr('Pricing')}</h1>
      <p className="intro">
        {checkoutTest
          ? tr('Test checkout · No real charges')
          : tr(
              'Paid plans are not available yet. You can use the tools now without entering payment details.',
            )}
      </p>
      <section>
        <h2>{tr('Planned prices in USD')}</h2>
        <div className="tierGrid">
          {tiers.map(({ name, icon: Icon, amount, interval, text }) => (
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
            </article>
          ))}
        </div>
      </section>
      <section className="planDetails">
        <div>
          <h2>{tr('Free limits when paid plans launch')}</h2>
          <p>
            {tr(
              'Each limit applies to one batch. Larger exports will require a purchase. All other tools, including Image Redactor, stay free.',
            )}
          </p>
          <div className="planLimits">
            {Object.values(offers).map(({ slug, unit, limit }) => (
              <a key={slug} href={route('/' + slug)}>
                <span>{toolAt('/' + slug)!.name}</span>
                <span>
                  <Check size={15} aria-hidden="true" />
                  {limit} {slug === offers.excel.slug ? tr('groups or row chunks') : tr(unit)}
                </span>
              </a>
            ))}
          </div>
        </div>
        <div>
          {!checkoutTest && (
            <>
              <h2>{tr('Available today')}</h2>
              <p>
                {tr(
                  'CSV downloads include up to three groups for free. Larger CSV batches are preview-only. The other tools currently have no paid limits. File and processing limits still apply.',
                )}
              </p>
            </>
          )}
          <h2>{tr('Payment and access')}</h2>
          <p>
            {tr(
              'Creem will handle checkout as the merchant of record and show the total, including any applicable taxes, before you pay. Access starts after payment confirmation. No physical goods are shipped.',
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
          <p className="planNotice">
            {checkoutTest
              ? tr('Test checkout · No real charges')
              : tr(
                  'Paid plans are not available yet. You can use the tools now without entering payment details.',
                )}
          </p>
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
                  'Creem will handle checkout as the merchant of record and show the total, including any applicable taxes, before you pay. Access starts after payment confirmation. No physical goods are shipped.',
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
