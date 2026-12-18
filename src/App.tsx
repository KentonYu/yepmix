import { allowed, privateSignal, setUsage, track } from './usage'
import { Home, featured } from './Home'
import ExportAccess from './ExportAccess'
import { BatchHint } from './PlanPicker'
import { sitePages, SitePage, SupportLinks, SupportEmail, PaymentPrivacy } from './SitePages'
import { Dropdown } from './Dropdown'
import { ProAccount } from './ProAccount'
import { batchPricing } from './paymentCopy'
import { tr, locale, route, languages, type Locale } from './i18n'
import { checkoutTest } from './mode'
import type { Workspace } from './workspace'
import { lazy, Suspense, useState, useRef, useEffect } from 'react'
import {
  ClipboardList,
  ChartColumnDecreasing,
  House,
  CalendarClock,
  ListFilter,
  CopyCheck,
  Combine,
  FileDown,
  GalleryHorizontal,
  FileImage,
  GitCompare,
  TextSearch,
  Building2,
  Braces,
  Database,
  Phone,
  ImageOff,
  PackageCheck,
  Sheet,
  ReceiptText,
  FilePenLine,
  FileLock2,
  FilePlus2,
  Landmark,
  Scissors,
  Stamp,
  FileText,
  Mails,
  Images,
  ScanFace,
  ShoppingBasket,
  BadgeDollarSign,
  CopyMinus,
  TableProperties,
  ScanBarcode,
  Clock3,
  Star,
  Search,
  Grid2X2,
  LayoutGrid,
  List,
  ShieldCheck,
  ChevronDown,
  Plus,
  FileSpreadsheet,
  Table2,
  Tags,
  FileDiff,
  FileOutput,
  Calculator as Calc,
  Percent,
  Tag,
  Columns2,
  Barcode,
  Store,
  ShoppingBag,
  ChartNoAxesCombined,
  Wallet,
  ArrowLeftRight,
  Receipt,
  Scale,
  CircleHelp,
  PanelLeft,
  X,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react'
import { tools, categories, tagline, toolAt, type Category, type Tool, type Slug } from './catalog'

const Studio = lazy(() => import('./Studio.jsx'))
const Files = lazy(() => import('./Files.jsx'))
const LargeCsv = lazy(() => import('./LargeCsv'))

export const icons: Record<Slug, LucideIcon> = {
  'pseudonymize-spreadsheet': FileLock2,
  'spreadsheet-completeness': ClipboardList,
  'flatten-category-hierarchy': ListFilter,
  'gtin-check-digit-audit': ScanBarcode,
  'email-list-audit': Mails,
  'conflicting-records': CopyCheck,
  'missing-invoice-numbers': ListFilter,
  'unpivot-spreadsheet': Columns2,
  'pivot-table-builder': Table2,
  'timesheet-cost-report': Clock3,
  'shared-expense-allocation': Combine,
  'loan-amortization-schedule': Calc,
  'revenue-recognition-schedule': CalendarClock,
  'depreciation-schedule': CalendarClock,
  'journal-balance-check': Landmark,
  'sales-tax-audit': Receipt,
  'early-payment-discounts': Percent,
  'vendor-payment-calendar': CalendarClock,
  'cash-flow-forecast': CalendarClock,
  'monthly-profit-loss': ChartNoAxesCombined,
  'budget-vs-actual': Wallet,
  'price-benchmark': ChartColumnDecreasing,
  'supplier-spend-concentration': Building2,
  'minimum-selling-prices': BadgeDollarSign,
  'price-waterfall': ChartColumnDecreasing,
  'catalog-price-update': Tags,
  'volume-price-breaks': ListFilter,
  'purchase-price-variance': ArrowLeftRight,
  'landed-cost-allocation': PackageCheck,
  'supplier-quote-comparison': Scale,
  'three-way-invoice-match': CopyCheck,
  'open-purchase-orders': PackageCheck,
  'supplier-otif-report': ClipboardList,
  'inventory-roi-report': ChartNoAxesCombined,
  'fefo-batch-allocation': ListFilter,
  'slow-moving-stock': CalendarClock,
  'weighted-stock-valuation': Wallet,
  'stock-transfer-planner': ArrowLeftRight,
  'stock-count-variance': Scale,
  'bundle-component-demand': Combine,
  'warehouse-pick-list': ClipboardList,
  'shipping-cost-recovery': PackageCheck,
  'marketplace-payout-audit': Wallet,
  'campaign-contribution': ChartNoAxesCombined,
  'shipping-delay-report': PackageCheck,
  'coupon-performance': Tags,
  'rfm-customer-segmentation': ChartColumnDecreasing,
  'customer-retention-cohorts': CalendarClock,
  'market-basket-analysis': ShoppingBasket,
  'product-return-rates': ArrowLeftRight,
  'order-profit-report': BadgeDollarSign,
  'accounts-receivable-aging': CalendarClock,
  'bank-transaction-categorizer': ListFilter,
  'duplicate-payment-finder': CopyCheck,
  'merge-organize-pdf': Combine,
  'compress-scanned-pdf': FileDown,
  'images-to-pdf': GalleryHorizontal,
  'pdf-to-images': FileImage,
  'compare-pdf-files': GitCompare,
  'pdf-to-text-ocr': TextSearch,
  'invoice-reconciliation': Scale,
  'csv-editor': TableProperties,
  'csv-diff': FileDiff,
  'json-to-csv': Braces,
  'csv-to-sqlite': Database,
  'company-name-cleaner': Building2,
  'phone-number-extractor': Phone,
  'batch-pdf-redactor': FileLock2,
  'bulk-fill-pdf-forms': FilePenLine,
  'invoice-quote-generator': FilePlus2,
  'invoice-to-excel': ReceiptText,
  'bank-statement-to-excel': Landmark,
  'pdf-to-excel': Sheet,
  'split-rename-pdf': Scissors,
  'batch-pdf-watermark': Stamp,
  'packing-slip-generator': PackageCheck,
  'address-label-maker': Mails,
  'bulk-product-photo-editor': Images,
  'image-redactor': ImageOff,
  'face-redactor': ScanFace,
  'etsy-fee-calculator': ShoppingBasket,
  'ebay-fee-calculator': BadgeDollarSign,
  'split-csv-by-column': Columns2,
  'split-excel-by-column': FileSpreadsheet,
  'remove-duplicates-csv': CopyMinus,
  'excel-lookup-merge': TableProperties,
  'bulk-barcode-generator': ScanBarcode,
  'compare-excel-files': FileDiff,
  'merge-csv-files': FileOutput,
  'margin-calculator': Percent,
  'unit-price-calculator': Calc,
  'discount-calculator': Tag,
  'sku-generator': Barcode,
  'inventory-reorder-calculator': ClipboardList,
  'abc-inventory-analysis': ChartColumnDecreasing,
  'marketplace-fee-calculator': Store,
  'roas-calculator': ChartNoAxesCombined,
  'currency-converter': ArrowLeftRight,
  'sales-tax-calculator': Receipt,
  'break-even-calculator': Scale,
}
const sections = Object.keys(categories) as Category[]
function Logo() {
  return (
    <a className="logo" href={route('/')}>
      <img src="/mark.svg" alt="" width={34} height={34} />
      YepMix
    </a>
  )
}
function Language({ path = '/' }: { path?: string }) {
  return (
    <Dropdown
      language
      label={tr('Language')}
      value={locale}
      options={Object.entries(languages).map(([value, label]) => ({ value, label, lang: value }))}
      onChange={(next) => location.assign(route(path, next as Locale) + location.hash)}
    />
  )
}
function Privacy() {
  return (
    <a className="privacy" href={route('/privacy')}>
      <ShieldCheck size={18} /> {tr('Processed locally')}{' '}
    </a>
  )
}
function getList(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(value) ? value.filter((v) => tools.some((t) => v === t.slug)) : []
  } catch {
    return []
  }
}
function saveList(key: string, items: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {
    /* usable without persistent storage */
  }
}
const tabs = {
  home: tr('Home'),
  all: tr('All tools'),
  favorites: tr('Favorites'),
  recent: tr('Recent'),
  ...categories,
}
type Tab = keyof typeof tabs
const tabIcons: Record<Tab, LucideIcon> = {
  home: House,
  all: LayoutGrid,
  favorites: Star,
  recent: Clock3,
  data: Table2,
  pricing: Tags,
  commerce: ShoppingBag,
  finance: Wallet,
  images: ShieldCheck,
  pdf:FileText,
}

function matches(t: Tool, query: string) {
  const normalize = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  const words = normalize(query).match(/[\p{L}\p{N}]+/gu) ?? []
  const text = normalize(
    [t.name, t.short, t.intro, t.keywords, categories[t.category], t.title].join(' '),
  ).replaceAll('-', ' ')
  // A Chinese query can combine Latin format names and Han characters without spaces.
  if (locale === 'zh' && /\p{Script=Han}/u.test(query)) {
    const compact = (s: string) => s.replace(/\s+/g, '')
    const haystack = compact(text)
    if (haystack.includes(compact(normalize(query)))) return true
    const parts = normalize(query).match(/\p{Script=Han}+|[a-z0-9]+/gu) ?? []
    return parts.every((part) => haystack.includes(part))
  }
  const ignore = new Set([
    'a',
    'an',
    'the',
    'for',
    'by',
    'in',
    'my',
    'of',
    'to',
    'how',
    'do',
    'i',
    'with',
    'and',
    'per',
    'two',
    'multiple',
  ])
  const terms = words.filter((w) => !ignore.has(w))
  return (terms.length ? terms : words).every(
    (q) => text.includes(q) || (q.endsWith('s') && q.length > 3 && text.includes(q.slice(0, -1))),
  )
}
function Directory() {
  const [interactive, ready] = useState(false)
  useEffect(() => ready(true), [])
  const [tab, setTab] = useState<Tab>('home')
  const [list, setList] = useState(false)
  const [search, setSearch] = useState('')
  const [favorites, setFavorites] = useState<string[]>([])
  const [recent, setRecent] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const menu = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    menu.current?.querySelector('button')?.focus()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = old
      trigger.current?.focus({ preventScroll: true })
    }
  }, [open])
  const filters = useRef<HTMLElement>(null)
  useEffect(() => {
    const bar = filters.current
    const selected = bar?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!bar || !selected) return
    const item = selected.getBoundingClientRect()
    const bounds = bar.getBoundingClientRect()
    if (item.left < bounds.left || item.right > bounds.right)
      bar.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2
  }, [tab, search])
  function view(next: boolean) {
    setList(next)
    try {
      localStorage.setItem('layout', next ? 'list' : 'grid')
    } catch {}
  }
  useEffect(() => {
    function sync() {
      try {
        setList(localStorage.getItem('layout') === 'list')
      } catch {}
      const hash = location.hash.slice(1)
      if (hash === 'all' || hash === 'home') window.scrollTo(0, 0)
      setTab(Object.hasOwn(tabs, hash) ? (hash as Tab) : 'home')
      setFavorites(getList('favorites'))
      setRecent(getList('recent'))
      setSearch('')
      setOpen(false)
    }
    function shortcut(e: KeyboardEvent) {
      if (e.key === '/' && e.target !== input.current && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        setOpen(false)
        requestAnimationFrame(() => input.current?.focus())
      }
      if (e.key === 'Escape') {
        setOpen(false)
        setSearch('')
        input.current?.blur()
      }
    }
    sync()
    window.addEventListener('hashchange', sync)
    window.addEventListener('pageshow', sync)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  function toggle(slug: string) {
    const next = favorites.includes(slug)
      ? favorites.filter((f) => f !== slug)
      : [slug, ...favorites]
    setFavorites(next)
    saveList('favorites', next)
  }
  function nav(id: Tab) {
    const Icon = tabIcons[id]
    return (
      <a
        key={id}
        href={'#' + id}
        aria-current={!search && tab === id ? 'page' : undefined}
        onClick={() => {
          window.scrollTo(0, 0)
          setTab(id)
          setSearch('')
          setOpen(false)
        }}
      >
        <Icon />
        {tabs[id]}
        {id === 'favorites' && favorites.length > 0 && <small>{favorites.length}</small>}
      </a>
    )
  }
  const visible = tools.filter((t) =>
    search
      ? matches(t, search)
      : tab === 'home' || tab === 'all' ||
        tab === t.category ||
        (tab === 'favorites' && favorites.includes(t.slug)) ||
        (tab === 'recent' && recent.includes(t.slug)),
  )
  function entryFor(t: Tool) {
    return t.slug === 'csv-editor' && /vcard|vcf|contact|kontakt|連絡先/i.test(search)
      ? 'vcard'
      : t.slug === 'csv-editor' && /script/i.test(search)
        ? 'javascript'
        : t.slug === 'split-csv-by-column' &&
            /\b(rows?|size|bytes?|zeilen|lignes|filas)\b|行数/i.test(search)
          ? 'advanced'
          : ''
  }
  function cardUrl(t: Tool) {
    const entry = entryFor(t)
    return route('/' + t.slug) + (entry ? '#' + entry : '')
  }
  const home = tab === 'home' && !search
  function card(t: Tool, pinned = false) {
    const entry = entryFor(t)
    const detail =
      entry === 'vcard'
        ? tr('Export') + ' → vCard (.vcf)'
        : entry === 'javascript'
          ? tr('Action') + ' → ' + tr('Run JavaScript')
          : entry === 'advanced'
            ? [tr('Advanced'), tr('Rows per file'), tr('File count'), tr('File size')].join(' · ')
            : t.short
    const Icon = icons[t.slug],
      saved = favorites.includes(t.slug)
    return (
      <article className={'toolCard ' + (pinned ? 'featuredTool ' : 'card ') + t.category} data-tool={pinned ? undefined : t.slug} key={t.slug}>
        <a href={cardUrl(t)}>
          {(!home || pinned || interactive) && (import.meta.env.DEV ? <Icon className="toolIcon" strokeWidth={1.7} /> : (
            <svg className="toolIcon" aria-hidden="true"><use href={'/tool-icons.svg#'+t.slug} /></svg>
          ))}
          <div>
            <h3>{t.name}</h3>
            {(!home || pinned) && <p>{detail}</p>}
          </div>
        </a>
        {(!home || pinned || interactive) && <button
          className="star"
          aria-label={tr('Favorite') + ' ' + t.name}
          title={saved ? tr('Remove from favorites') : tr('Add to favorites')}
          aria-pressed={saved}
          onClick={() => toggle(t.slug)}
        >
          <svg aria-hidden="true">
            <use href="#favorite-icon" />
          </svg>
        </button>}
      </article>
    )
  }
  return (
    <div className={'directory' + (open ? ' showNav' : '')}>
      {open && (
        <button
          className="scrim"
          aria-label={tr('Close tools menu')}
          onClick={() => setOpen(false)}
        />
      )}
      <aside ref={menu}>
        <div className="brand">
          <Logo />
          <button
            className="mobile"
            aria-label={tr('Close sidebar')}
            onClick={() => setOpen(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label={tr('Browse tools')}>
          {nav('home')}
          {nav('all')}
          {nav('favorites')}
          {nav('recent')}
          <h2>{tr('Categories')}</h2>
          {sections.map(nav)}
        </nav>
        <div className="bottom">
          <a href={route('/pricing')}>
            <Receipt /> {tr('Pricing')}
          </a>
          <a href={route('/help')}>
            <CircleHelp /> {tr('Help')}{' '}
          </a>
          <a href={route('/privacy')}>
            <ShieldCheck /> {tr('Privacy')}{' '}
          </a>
        </div>
      </aside>
      <div className="directoryBody" inert={open}>
        <header>
          <button
            className="mobile"
            ref={trigger}
            aria-label={tr('Open tools menu')}
            aria-expanded={open}
            onClick={() => setOpen(true)}
          >
            <PanelLeft />
          </button>
          <div className="mobile">
            <Logo />
          </div>
          <label className="toolSearch">
            <Search size={19} />
            <input
              ref={input}
              type="search"
              aria-label={tr('Search tools')}
              placeholder={tr('Search tools, e.g. PDF to Excel')}
              value={search}
              onChange={(e) => {
                track('search')
                setSearch(e.target.value)
                window.scrollTo(0, 0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && visible.length === 1) location.assign(cardUrl(visible[0]))
              }}
            />
            {search ? (
              <button
                aria-label={tr('Clear search')}
                onClick={() => {
                  setSearch('')
                  input.current?.focus()
                }}
              >
                <X size={16} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </label>
          <Privacy />
          <Language />
        </header>
        <main>
          <svg width="0" height="0" aria-hidden="true" className="iconDefinitions">
            <defs>
              <Star id="favorite-icon" size={19} fill="inherit" />
            </defs>
          </svg>
          {home && <>
            <Home />
            <section className="featured">
              <div className="rowTop">
                <h2>{tr('Popular tools')}</h2>
                <a href="#all">{tr('All {n} tools').replace('{n}',String(tools.length))}<ArrowRight size={18}/></a>
              </div>
              <div className="cards">{featured.map(slug => card(tools.find(t => t.slug === slug)!, true))}</div>
            </section>
          </>}
          <div className="rowTop" id={home ? 'all' : undefined}>
            {home ? <h2>{tabs.all}</h2> : <h1>{search ? tr('Search results') : tabs[tab]}</h1>}
            <div className="mode">
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  aria-label={v ? tr('List view') : tr('Grid view')}
                  aria-pressed={list === v}
                  onClick={() => view(v)}
                >
                  {v ? <List /> : <Grid2X2 />}
                </button>
              ))}
            </div>
          </div>
          {!home && <p>
            {search
              ? visible.length +
                (visible.length === 1 ? ' ' + tr('matching tool') : ' ' + tr('matching tools'))
              : tab === 'favorites'
                ? tr('Star tools to keep them here on this device.')
                : tab === 'recent'
                  ? tr('Recently opened tools on this device.')
                  : tab === 'all'
                    ? tagline
                    : tools.filter((t) => t.category === tab).length +
                      ' ' +
                      tr('tools · No account required')}
          </p>}
          {!search && tab !== 'recent' && tab !== 'favorites' && (
            <nav ref={filters} className="quickNav" aria-label={tr('Filter by category')}>
              {nav('all')}
              {sections.map(nav)}
            </nav>
          )}
          {!visible.length && (
            <div className="empty">
              <p>
                {search
                  ? tr('No results. Try “CSV” or “price”.')
                  : tab === 'favorites'
                    ? tr('No favorites yet.')
                    : tr('No recent tools yet.')}
              </p>
              <a href="#all" onClick={() => setSearch('')}>
                {' '}
                {tr('Browse all tools')}{' '}
              </a>
            </div>
          )}
          <div className={(home ? 'compactIndex ' : '') + (list ? 'list' : '')}>
            {!search && (tab === 'recent' || tab === 'favorites') ? (
              <div className="cards">
                {[...visible]
                  .sort((a, b) => {
                    const order = tab === 'recent' ? recent : favorites
                    return order.indexOf(a.slug) - order.indexOf(b.slug)
                  })
                  .map(t => card(t))}
              </div>
            ) : (
              sections.map((c) => {
                const group = visible.filter((t) => t.category === c)
                return group.length ? (
                  <section key={c}>
                    {tab !== c || search ? <h2 className="categoryName">{home ? <a href={'#'+c} onClick={()=>window.scrollTo(0,0)}>{categories[c]} <ArrowRight size={16}/></a> : categories[c]}</h2> : null}
                    <div className="cards">{group.map(t => card(t))}</div>
                  </section>
                ) : null
              })
            )}
          </div>
          {(home || tab === 'all') && !search && !checkoutTest && (
            <section className="directoryNotes">
              <h2 className="categoryName">{tr('Using YepMix')}</h2>
              <p>{tr('Files and values are processed in this browser. You do not need an account.')} <a href={route('/privacy')}>{tr('Privacy')}</a></p>
              <p>{tr('Successful batches unlock automatically while you have free credits. After that, preview for free and choose whether to unlock. Single calculations, samples and templates are always free.')} {tr('This browser shares 3 free batches across all tools. Credits reset at local midnight on the first of each month.')} <a href={route('/pricing')}>{tr('Pricing')}</a></p>
            </section>
          )}
          {tab === 'recent' && recent.length > 0 && !search && (
            <button
              className="link add"
              onClick={() => {
                setRecent([])
                saveList('recent', [])
              }}
            >
              {' '}
              {tr('Clear recent tools')}{' '}
            </button>
          )}
        </main>
        <Footer />
      </div>
    </div>
  )
}

function priceLink(active: boolean) {
  return active ? { target: '_blank', rel: 'noopener', title: tr('Open in a new tab') } : {}
}
function Top({ path, active }: { path: string; active: boolean }) {
  const dropdown = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function close(e: Event) {
      if (dropdown.current && !dropdown.current.contains(e.target as Node))
        dropdown.current.open = false
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [])
  return (
    <header className="toolTop">
      <div>
        <Logo />
        <details
          ref={dropdown}
          onKeyDown={(e) => {
            if (e.key === 'Escape') e.currentTarget.open = false
          }}
        >
          <summary>
            {' '}
            {tr('All tools')} <ChevronDown size={15} />
          </summary>
          <nav aria-label={tr('All tools')}>
            <a href={route('/')}>
              {' '}
              {tr('All tools')} <ArrowRight size={16} />
            </a>
            {sections.map((c) => (
              <section key={c}>
                <strong>{categories[c]}</strong>
                {tools
                  .filter((t) => t.category === c)
                  .map((t) => (
                    <a key={t.slug} href={route('/' + t.slug)}>
                      {t.name}
                    </a>
                  ))}
              </section>
            ))}
          </nav>
        </details>
        <a href={route('/pricing')} {...priceLink(active)}>
          {tr('Pricing')}
          {active && ' ↗'}
        </a>
        <a href={route('/help')}>{tr('Help')}</a>
        <Privacy />
        <Language path={path} />
      </div>
    </header>
  )
}
function Example({ id }: { id: Slug }) {
  const split = id === 'split-csv-by-column',
    excel = id === 'compare-excel-files'
  const rows = excel
    ? [
        ['SKU', tr('Original'), tr('Updated')],
        ['A01', '12', '15'],
        ['A02', '16', '16'],
        ['A03', '8', '—'],
        ['A04', '—', '9'],
      ]
    : split
      ? [
          ['OrderID', 'Store', 'Note'],
          ['00001', 'A', 'demo'],
          ['00002', 'B', 'demo'],
          ['00003', 'C', 'demo'],
          ['00004', 'D', 'demo'],
          ['00005', 'A', 'demo'],
        ]
      : [
          [tr('File'), tr('Rows'), tr('Headers')],
          ['January.csv', '2', 'Order ID, Store, Total'],
          ['February.csv', '2', 'Store, Total, Order ID'],
        ]
  const output = excel
    ? [['yepmix-differences.csv', tr('3 differences')]]
    : split
      ? [
          ['001-A.csv', tr('2 rows')],
          ['002-B.csv', tr('1 row')],
          ['003-C.csv', tr('1 row')],
          ['004-D.csv', tr('1 row')],
        ]
      : [['yepmix-merged.csv', tr('4 rows')]]
  return (
    <div className={split ? 'example splitExample' : 'example'}>
      <h2>
        {' '}
        {tr('Example')}{' '}
        <span>
          {excel
            ? tr('Match by SKU')
            : split
              ? tr('Split orders by Store')
              : tr('Combine sales by month')}
        </span>
      </h2>
      <table>
        <thead>
          <tr>
            {rows[0].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(1).map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{tr('Output')}</h3>
      {output.map(([file, n]) => (
        <div className="sampleFile" key={file}>
          <FileSpreadsheet size={18} />
          {file}
          <span>{n}</span>
        </div>
      ))}
    </div>
  )
}
function UsagePreference() {
  const [value, set] = useState<boolean>()
  const [locked, lock] = useState(false)
  useEffect(() => {
    function sync() {
      set(allowed())
      lock(privateSignal())
    }
    sync()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  return (
    <label className="usagePreference">
      <input
        type="checkbox"
        checked={!!value}
        disabled={value === undefined || locked}
        onChange={e => {
          setUsage(e.target.checked)
          set(allowed())
        }}
      />
      {tr('Allow anonymous usage statistics in this browser')}
    </label>
  )
}

function Product({
  View,
  tool,
  active,
  setActive,
}: {
  tool: Tool
  View: Workspace
  active: boolean
  setActive: (value: boolean) => void
}) {
  const [mode, setMode] = useState<'quick' | 'advanced' | 'large'>('quick')
  const advanced = mode === 'advanced'
  const [largeFile, setLargeFile] = useState<File>()
  function large(file?: File) {
    setLargeFile(file)
    setMode('large')
    setActive(!!file)
  }
  const edited = useRef<EventTarget | null>(null)
  const splitMode = tool.slug === 'split-csv-by-column' || tool.slug === 'split-excel-by-column'
  const hasModes =
    splitMode || tool.slug === 'compare-excel-files' || tool.slug === 'merge-csv-files'
  useEffect(() => {
    if (splitMode && location.hash === '#advanced') setMode('advanced')
    saveList('recent', [tool.slug, ...getList('recent').filter((t) => t !== tool.slug)])
  }, [tool.slug])
  const split = tool.slug === 'split-csv-by-column'
  const pricing = batchPricing(tool.slug)
  return (
    <main
      className="product"
      onDropCapture={() => track('tool_start')}
      onChangeCapture={(e) => {
        if (!(e.target instanceof Element) || e.target.closest('dialog')) return
        track('tool_start')
        if (e.target instanceof HTMLInputElement && e.target.closest('.calc .inputs'))
          edited.current = e.target
      }}
      onBlurCapture={(e) => {
        if (edited.current !== e.target) return
        edited.current = null
        if (!e.currentTarget.querySelector('.calc [role="alert"]')) track('calculation')
      }}
    >
      <div className="crumb">
        <a href={route('/')}>{tr('All tools')}</a>
        <span>/</span>
        <a href={route('/#' + tool.category)}>{categories[tool.category]}</a>
      </div>
      {checkoutTest && pricing && (
        <div className="sandboxNotice">
          <strong>{tr('Test checkout · No real charges')}</strong>
          {' · '}
          <a href={route('/help#pro')}>{tr('Manage or restore Pro')}</a>
          <p>
            {tr(
              !split
                ? 'Use test data only. Never enter real payment details.'
                : 'Select “Test a paid batch”, then choose Store. Use the test card 4111 1111 1111 1111 with any future expiry and three-digit CVC. Never enter real card details.',
            )}
          </p>
        </div>
      )}
      <h1>{split && advanced ? tr('Split CSV files') : tool.name}</h1>
      <p className="intro">
        {split && advanced
          ? tr(
              'Split by row count, file size or column. Preview the files before downloading your ZIP.',
            )
          : tool.intro}
      </p>
      <ExportAccess slug={tool.slug} />
      {pricing && !active && <BatchHint slug={tool.slug} />}
      {hasModes && !active && (
        <div className="fileModes">
          <button aria-pressed={mode === 'quick'} onClick={() => setMode('quick')}>
            {tr('Quick')}
          </button>
          <button aria-pressed={advanced} onClick={() => setMode('advanced')}>
            {tr('Advanced')}
          </button>
          {split && (
            <button aria-pressed={mode === 'large'} onClick={() => large()}>
              {tr('Large CSV')}
            </button>
          )}
          <span>
            {mode === 'large'
              ? 'CSV · TSV · TXT'
              : split && !advanced
                ? tr('Use Advanced to split by rows, size or file count.')
                : splitMode
                  ? tr('Rows per file') +
                    ' · ' +
                    tr('File count') +
                    ' · ' +
                    tr('File size') +
                    ' · JSON · SQLite'
                  : tool.slug === 'compare-excel-files'
                    ? tr('Advanced: choose sheets and export a color-coded report.')
                    : tr('Advanced: combine different headers and remove duplicates.')}
          </span>
        </div>
      )}
      {mode !== 'quick' ? (
        <Suspense fallback={<div className="task" role="status">{tr('Loading…')}</div>}>
          {mode === 'large' ? (
            <LargeCsv file={largeFile} choose={large} />
          ) : splitMode ? (
            <Studio slug={tool.slug} onActive={setActive} />
          ) : (
            <div className="batchTools">
              <Files slug={tool.slug} onActive={setActive} />
            </div>
          )}
        </Suspense>
      ) : split || tool.slug === 'compare-excel-files' || tool.slug === 'merge-csv-files' ? (
        <div className={active ? 'working' : 'task'}>
          <View onActive={setActive} onLarge={large} />
          {!active && <Example id={tool.slug} />}
        </div>
      ) : (
        <View onActive={setActive} onLarge={large} />
      )}
      <div className="rate" id="pricing">
        {pricing ? (
          <strong>{pricing}</strong>
        ) : (
          <>
            <strong>{tr('Free to use.')}</strong> {tr('No sign-up or subscription.')}{' '}
          </>
        )}{' '}
        <a href={route('/pricing')} {...priceLink(active)}>
          {tr('Pricing')} {active ? '↗' : '→'}
        </a>
      </div>
      <section className="faq">
        <h2>{tr('Frequently asked questions')}</h2>
        {tool.questions.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus size={18} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section>
        <h2 className="categoryName">{tr('Related tools')}</h2>
        <div className="related">
          {tools
            .filter((t) =>
              (t.category === tool.category && t.slug !== tool.slug) ||
              (t.slug === 'invoice-reconciliation' &&
                (tool.slug === 'invoice-to-excel' || tool.slug === 'bank-statement-to-excel')),
            )
            .map((t) => (
              <a key={t.slug} href={route('/' + t.slug)}>
                {t.name}
                <ArrowRight size={16} />
              </a>
            ))}
        </div>
      </section>
    </main>
  )
}
function Info({ path }: { path: string }) {
  return (
    <main className="product info">
      {path === '/privacy' ? (
        <>
          <h1>{tr('Privacy')}</h1>
          <h2>{tr('Files and calculations')}</h2>
          <p>
            {' '}
            {tr(
              'YepMix reads spreadsheets and creates downloads in your browser. Your file contents, file names, values and calculations are not sent to our servers. Close the tab or start over to release the working copy. Downloaded files stay on your device.',
            )}{' '}
          </p>
          <p>
            {tr(
              'Photos, face locations and detected text stay in your browser. Scanning downloads the required models from YepMix.',
            )}
          </p>
          <p>
            {tr(
              'If you save a collection in CSV Editor, this browser keeps the table, column settings and saved filters on this device. Anyone using this browser profile can open them. Delete them in Saved collections or clear site data.',
            )}
          </p>
          <p>
            {tr(
              'CSV Editor runs scripts offline. Saved scripts stay in this browser profile until you delete them or clear site data.',
            )}
          </p>
          <h2>{tr('Browser settings')}</h2>
          <p>
            {' '}
            {tr(
              'Your browser saves your preferred directory view and the IDs of favorite and recent tools on this device. Remove stars or clear recent tools from the directory. Clearing site data removes both lists.',
            )}{' '}
          </p>
          {!checkoutTest && <PaymentPrivacy />}
          {checkoutTest && (
            <>
              <h2>{tr('Test payments')}</h2>
              <p>
                {tr(
                  'For Pro, we store subscription identifiers, billing status and a hash of your purchase email and license key for recovery.',
                )}
              </p>
              <p>
                {tr('Creem handles test checkout details under its')}{' '}
                <a href="https://www.creem.io/privacy">{tr('privacy policy')}</a>
                {tr(
                  '. Use test data only. This browser stores a salted fingerprint locally. An anonymous cookie and random batch ID link your order with a 24-hour download window. Clearing site data prevents automatic recovery. We store order identifiers and payment status separately from your file.',
                )}
              </p>
            </>
          )}
          {!checkoutTest && (
            <>
              <h2 id="usage">{tr('Anonymous usage statistics')}</h2>
              <p>{tr('To improve tools and checkout, we count page views, searches, tool use, errors, results, unlocks, downloads and checkout steps. We send only the page or tool, event type, interface language, screen size group and plan to Cloudflare Workers Analytics Engine. Records are kept for three months.')}</p>
              <p>{tr('Usage reports exclude file names, contents, input values, search terms, full URLs, IP addresses and payment identifiers. We use no analytics cookies, visitor IDs or session recordings.')}</p>
              <UsagePreference />
              <p>{tr('Turn this off to stop future browser reports on this device. The preference stays in this browser. We honor Do Not Track and Global Privacy Control. Verified purchases still count toward sales totals without customer or order IDs.')}</p>
            </>
          )}
          <h2>{tr('Hosting')}</h2>
          <p>
            {' '}
            {tr(
              'Cloudflare serves these pages and may process technical information such as your IP address, requested URL and browser information to deliver and protect the site. YepMix has no user accounts.',
            )}{' '}
          </p>
          <h2>{tr('Contact support')}</h2>
          <p>
            {tr(
              'If you contact us, we use your email address and message to respond. We retain support and payment records only as needed to provide service, resolve disputes and meet legal obligations. Email us to request access, correction or deletion of your data.',
            )}
          </p>
          <SupportLinks />
        </>
      ) : path === '/help' ? (
        <>
          <h1>{tr('Help')}</h1>
          <h2 id="pricing">{tr('Pricing')}</h2>
          <p>
            <a href={route('/pricing')}>{tr('Prices in USD')} →</a>
          </p>
          {checkoutTest && <p>{tr('Test checkout · No real charges')}</p>}
          <p>
            {tr('24-hour pass')} ·{' '}
            {tr('All tools and batches in this browser for 24 hours. No automatic renewal.')}{' '}
            {tr('Keep cookies enabled. Clearing them removes access to your pass.')}
          </p>
          <ProAccount />
          {!checkoutTest ? (
            <>
              <p>{batchPricing('')}</p>
              <p>
                {tr(
                  'One successful batch uses one credit. View, copy or download the result and repeat the same batch within 24 hours at no extra cost.',
                )}
              </p>
            </>
          ) : (
            tools
              .filter((t) => batchPricing(t.slug))
              .map((t) => (
                <p key={t.slug}>
                  <a href={route('/' + t.slug)}>{t.name}</a> · {batchPricing(t.slug)}
                </p>
              ))
          )}
          <p>
            {tr(
              'Keep this tab open. Use the same files and settings in this browser to reopen the result for 24 hours.',
            )}
          </p>
          <h2>{tr('Using spreadsheet tools')}</h2>
          <p>
            {' '}
            {tr(
              'Keep the original files. Close them in your spreadsheet application after saving. Choose a tool, try its sample and check the output before sharing it. Files stay on your device.',
            )}{' '}
          </p>
          <h2>{tr('Having trouble?')}</h2>
          <p>
            {' '}
            {tr(
              'Use a current desktop browser. For CSV files, save as UTF-8 with unique column headers. For Excel, put your table on the first sheet and save a copy with formulas converted to values. Only open trusted files in a spreadsheet application.',
            )}{' '}
          </p>
          <SupportLinks />
          <h2>{tr('Explore tools')}</h2>
          {tools.map((t) => (
            <p key={t.slug}>
              <a href={route('/' + t.slug)}>{t.name}</a>
            </p>
          ))}
        </>
      ) : (
        <>
          <h1>{tr('Page not found')}</h1>
          <p>
            <a href={route('/')}>{tr('Browse all tools')}</a>
          </p>
        </>
      )}
    </main>
  )
}
function Footer({ active = false } = {}) {
  return (
    <footer>
      <Logo />
      <a href={route('/pricing')} {...priceLink(active)}>
        {tr('Pricing')}
        {active && ' ↗'}
      </a>
      <a href={route('/help')}>{tr('Help')}</a>
      <a href={route('/terms')}>{tr('Terms of Service')}</a>
      <a href={route('/privacy')}>{tr('Privacy')}</a>
      <a href={route('/refunds')}>{tr('Refund policy')}</a>
      <a href={route('/contact')}>{tr('Contact support')}</a>
      <SupportEmail />
    </footer>
  )
}
export function App({ path, View }: { path: string; View?: Workspace }) {
  const tool = toolAt(path)
  const [active, setActive] = useState(false)
  return path === '/' ? (
    <Directory />
  ) : (
    <>
      <Top path={path} active={active} />
      {tool && View ? (
        <Product {...{ tool, active, setActive, View }} />
      ) : Object.hasOwn(sitePages, path) ? (
        <SitePage path={path as keyof typeof sitePages} />
      ) : (
        <Info path={path} />
      )}
      <Footer active={active} />
    </>
  )
}
