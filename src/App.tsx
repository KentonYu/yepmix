import {checkoutTest} from './mode'
import { useState, useRef, useEffect } from 'react'
import {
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
import { SkuGenerator } from './SkuGenerator'
import Splitter from './Splitter'
import { FileTools } from './FileTools'
import { Calculator } from './Calculator'

const icons: Record<Slug, LucideIcon> = {
  'split-csv-by-column': Columns2,
  'compare-excel-files': FileDiff,
  'merge-csv-files': FileOutput,
  'margin-calculator': Percent,
  'unit-price-calculator': Calc,
  'discount-calculator': Tag,
  'sku-generator': Barcode,
  'marketplace-fee-calculator': Store,
  'roas-calculator': ChartNoAxesCombined,
  'currency-converter': ArrowLeftRight,
  'sales-tax-calculator': Receipt,
  'break-even-calculator': Scale,
}
const sections = Object.keys(categories) as Category[]
function Logo() {
  return (
    <a className="logo" href="/">
      <img src="/mark.svg" alt="" width={34} height={34} />
      YepMix
    </a>
  )
}
function Privacy() {
  return (
    <a className="privacy" href="/privacy">
      <ShieldCheck size={18} />
      Processed locally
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
const tabs = { all: 'All tools', favorites: 'Favorites', recent: 'Recent', ...categories }
type Tab = keyof typeof tabs
const tabIcons: Record<Tab, LucideIcon> = {
  all: LayoutGrid,
  favorites: Star,
  recent: Clock3,
  data: Table2,
  pricing: Tags,
  commerce: ShoppingBag,
  finance: Wallet,
}

function matches(t: Tool, query: string) {
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? []
  const text = [t.name, t.short, t.intro, t.keywords, categories[t.category], t.title]
    .join(' ')
    .toLowerCase()
    .replaceAll('-', ' ')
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
  const [tab, setTab] = useState<Tab>('all')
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
      setTab(Object.hasOwn(tabs, hash) ? (hash as Tab) : 'all')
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
      : tab === 'all' ||
        tab === t.category ||
        (tab === 'favorites' && favorites.includes(t.slug)) ||
        (tab === 'recent' && recent.includes(t.slug)),
  )
  function card(t: Tool) {
    const Icon = icons[t.slug],
      saved = favorites.includes(t.slug)
    return (
      <article className={'card ' + t.category} data-tool={t.slug} key={t.slug}>
        <a href={'/' + t.slug}>
          <Icon className="toolIcon" strokeWidth={1.7} />
          <div>
            <h3>{t.name}</h3>
            <p>{t.short}</p>
          </div>
        </a>
        <button
          className="star"
          aria-label={'Favorite ' + t.name}
          title={saved ? 'Remove from favorites' : 'Add to favorites'}
          aria-pressed={saved}
          onClick={() => toggle(t.slug)}
        >
          <Star size={19} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </article>
    )
  }
  return (
    <div className={'directory' + (open ? ' showNav' : '')}>
      {open && (
        <button className="scrim" aria-label="Close tools menu" onClick={() => setOpen(false)} />
      )}
      <aside ref={menu}>
        <div className="brand">
          <Logo />
          <button className="mobile" aria-label="Close sidebar" onClick={() => setOpen(false)}>
            <X />
          </button>
        </div>
        <nav aria-label="Browse tools">
          {nav('all')}
          {nav('favorites')}
          {nav('recent')}
          <h2>Categories</h2>
          {sections.map(nav)}
        </nav>
        <div className="bottom">
          <a href="/help">
            <CircleHelp />
            Help
          </a>
          <a href="/privacy">
            <ShieldCheck />
            Privacy
          </a>
        </div>
      </aside>
      <div className="directoryBody" inert={open}>
        <header>
          <button
            className="mobile"
            ref={trigger}
            aria-label="Open tools menu"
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
              aria-label="Search tools"
              placeholder="Search tools by name or task"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                window.scrollTo(0, 0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && visible.length === 1)
                  location.assign('/' + visible[0].slug)
              }}
            />
            {search ? (
              <button
                aria-label="Clear search"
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
        </header>
        <main>
          <div className="rowTop">
            <h1>{search ? 'Search results' : tabs[tab]}</h1>
            <div className="mode">
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  aria-label={v ? 'List view' : 'Grid view'}
                  aria-pressed={list === v}
                  onClick={() => view(v)}
                >
                  {v ? <List /> : <Grid2X2 />}
                </button>
              ))}
            </div>
          </div>
          <p>
            {search
              ? visible.length + (visible.length === 1 ? ' matching tool' : ' matching tools')
              : tab === 'favorites'
                ? 'Star tools to keep them here on this device.'
                : tab === 'recent'
                  ? 'Recently opened tools on this device.'
                  : tab === 'all'
                    ? tagline
                    : tools.filter((t) => t.category === tab).length +
                      ' tools · No account required'}
          </p>
          {!search && tab !== 'recent' && tab !== 'favorites' && (
            <nav ref={filters} className="quickNav" aria-label="Filter by category">
              {nav('all')}
              {sections.map(nav)}
            </nav>
          )}
          {!visible.length && (
            <div className="empty">
              <p>
                {search
                  ? 'No results. Try “CSV” or “price”.'
                  : tab === 'favorites'
                    ? 'No favorites yet.'
                    : 'No recent tools yet.'}
              </p>
              <a href="#all" onClick={() => setSearch('')}>
                Browse all tools
              </a>
            </div>
          )}
          <div className={list ? 'list' : ''}>
            {!search && (tab === 'recent' || tab === 'favorites') ? (
              <div className="cards">
                {[...visible]
                  .sort((a, b) => {
                    const order = tab === 'recent' ? recent : favorites
                    return order.indexOf(a.slug) - order.indexOf(b.slug)
                  })
                  .map(card)}
              </div>
            ) : (
              sections.map((c) => {
                const group = visible.filter((t) => t.category === c)
                return group.length ? (
                  <section key={c}>
                    {tab !== c || search ? <h2 className="categoryName">{categories[c]}</h2> : null}
                    <div className="cards">{group.map(card)}</div>
                  </section>
                ) : null
              })
            )}
          </div>
          {tab === 'recent' && recent.length > 0 && !search && (
            <button
              className="link add"
              onClick={() => {
                setRecent([])
                saveList('recent', [])
              }}
            >
              Clear recent tools
            </button>
          )}
        </main>
      </div>
    </div>
  )
}

function Top() {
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
            All tools <ChevronDown size={15} />
          </summary>
          <nav aria-label="All tools">
            <a href="/">
              All tools <ArrowRight size={16} />
            </a>
            {sections.map((c) => (
              <section key={c}>
                <strong>{categories[c]}</strong>
                {tools
                  .filter((t) => t.category === c)
                  .map((t) => (
                    <a key={t.slug} href={'/' + t.slug}>
                      {t.name}
                    </a>
                  ))}
              </section>
            ))}
          </nav>
        </details>
        <a href="/help#pricing">Pricing</a>
        <a href="/help">Help</a>
        <Privacy />
      </div>
    </header>
  )
}
function Example({ id }: { id: Slug }) {
  const split = id === 'split-csv-by-column',
    excel = id === 'compare-excel-files'
  const rows = excel
    ? [
        ['SKU', 'Original', 'Updated'],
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
          ['File', 'Rows', 'Headers'],
          ['January.csv', '2', 'Order ID, Store, Total'],
          ['February.csv', '2', 'Store, Total, Order ID'],
        ]
  const output = excel
    ? [['yepmix-differences.csv', '3 differences']]
    : split
      ? [
          ['001-A.csv', '2 rows'],
          ['002-B.csv', '1 row'],
          ['003-C.csv', '1 row'],
          ['004-D.csv', '1 row'],
        ]
      : [['yepmix-merged.csv', '4 rows']]
  return (
    <div className={split ? 'example splitExample' : 'example'}>
      <h2>
        Example{' '}
        <span>
          {excel ? 'Match by SKU' : split ? 'Split orders by Store' : 'Combine sales by month'}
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
      <h3>Output</h3>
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
function Product({ tool }: { tool: Tool }) {
  const [active, setActive] = useState(false)
  useEffect(() => {
    saveList('recent', [tool.slug, ...getList('recent').filter((t) => t !== tool.slug)])
  }, [tool.slug])
  const split = tool.slug === 'split-csv-by-column'
  return (
    <main className="product">
      <div className="crumb">
        <a href="/">All tools</a>
        <span>/</span>
        <a href={'/#' + tool.category}>{categories[tool.category]}</a>
      </div>
      {split&&checkoutTest&&<div className="sandboxNotice"><strong>Test checkout · No real charges</strong><p>Select “Test a paid batch”, then choose Store. Use the test card 4111 1111 1111 1111 with any future expiry and three-digit CVC. Never enter real card details.</p></div>}
      <h1>{tool.name}</h1>
      <p className="intro">{tool.intro}</p>
      {tool.category === 'data' ? (
        <div className={active ? 'working' : 'task'}>
          {split ? (
            <Splitter onActive={setActive} />
          ) : (
            <FileTools excel={tool.slug === 'compare-excel-files'} onActive={setActive} />
          )}
          {!active && <Example id={tool.slug} />}
        </div>
      ) : tool.slug === 'sku-generator' ? (
        <SkuGenerator />
      ) : (
        <Calculator id={tool.slug} />
      )}
      <div className="rate" id="pricing">
        {split ? (
          <>
            <strong>Up to 3 groups free.</strong> {checkoutTest?'4–200 groups · $3.99 per batch in test mode.':'4–200 groups are preview-only. ZIP downloads coming soon at $3.99 per batch.'}
          </>
        ) : (
          <>
            <strong>Free to use.</strong> No sign-up or subscription.
          </>
        )}
      </div>
      <section className="faq">
        <h2>Frequently asked questions</h2>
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
        <h2 className="categoryName">Related tools</h2>
        <div className="related">
          {tools
            .filter((t) => t.category === tool.category && t.slug !== tool.slug)
            .map((t) => (
              <a key={t.slug} href={'/' + t.slug}>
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
          <h1>Privacy</h1>
          <h2>Files and calculations</h2>
          <p>
            YepMix reads spreadsheets and creates downloads in your browser. Your file contents,
            file names, values and calculations are not sent to our servers. Close the tab or start
            over to release the working copy. Downloaded files stay on your device.
          </p>
          <h2>Browser settings</h2>
          <p>
            Your browser saves your preferred directory view and the IDs of favorite and recent
            tools on this device. Remove stars or clear recent tools from the directory. Clearing
            site data removes both lists.
          </p>
          {checkoutTest&&<><h2>Test payments</h2><p>Creem handles test checkout details under its <a href="https://www.creem.io/privacy">privacy policy</a>. Use test data only. This browser stores a salted fingerprint locally. An anonymous cookie and random batch ID link your order with a 24-hour download window. Clearing site data prevents automatic recovery. We store order identifiers and payment status separately from your file.</p></>}
          <h2>Hosting</h2>
          <p>
            Cloudflare serves these pages and may process technical information such as your IP
            address, requested URL and browser information to deliver and protect the site. YepMix
            has no analytics scripts or user accounts.
          </p>
        </>
      ) : path === '/help' ? (
        <>
          <h1>Help</h1>
          <h2 id="pricing">Pricing</h2>
          <p>
            All tools are free to try. Split CSV by Column includes free ZIP downloads for up to
            three groups and the built-in sample. Larger batches can be previewed. {checkoutTest?'Test checkout costs $3.99 in simulated funds. Restore a paid ZIP for 24 hours by choosing the same file, delimiter and column in the same browser.':'A $3.99 one-time download option is planned. Checkout is not enabled.'}
          </p>
          <h2>Using spreadsheet tools</h2>
          <p>
            Keep the original files. Close them in your spreadsheet application after saving. Choose
            a tool, try its sample and check the output before sharing it. Files stay on your
            device.
          </p>
          <h2>Having trouble?</h2>
          <p>
            Use a current desktop browser. For CSV files, save as UTF-8 with unique column headers.
            For Excel, put your table on the first sheet and save a copy with formulas converted to
            values. Only open trusted files in a spreadsheet application.
          </p>
          <h2>Explore tools</h2>
          {tools.map((t) => (
            <p key={t.slug}>
              <a href={'/' + t.slug}>{t.name}</a>
            </p>
          ))}
        </>
      ) : (
        <>
          <h1>Page not found</h1>
          <p>
            <a href="/">Browse all tools</a>
          </p>
        </>
      )}
    </main>
  )
}
export function App({ path }: { path: string }) {
  const tool = toolAt(path)
  return path === '/' ? (
    <Directory />
  ) : (
    <>
      <Top />
      {tool ? <Product tool={tool} /> : <Info path={path} />}
      <footer>
        <Logo />
        <a href="/help">Help & pricing</a>
        <a href="/privacy">Privacy</a>
      </footer>
    </>
  )
}
