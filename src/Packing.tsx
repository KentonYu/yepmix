import { toolAlert } from './usage'
import { useResultAccess } from './ResultAccess'
import { useState, useLayoutEffect, useMemo } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  X,
  ChevronDown,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { SheetStart, type EditorProps } from './SheetStart'
import { tr, locale, errorText } from './i18n'
import { Dropdown } from './Dropdown'
import { save } from './download'
import { csv } from './data.js'
import { pack, columns, fields, ordersSample, pickTable, type Mapping } from './packing'
import { stocks, paginate, type Settings, type Plan } from './packingPages'

export function Packing({ onActive }: { onActive: (v: boolean) => void }) {
  return (
    <SheetStart
      onActive={onActive}
      Editor={Editor}
      sample={ordersSample}
      filename="orders.csv"
      prompt="Drop your orders here"
      limit="Use up to 5,000 rows and 500 orders."
    >
      <div className="example mailExample">
        <h2>{tr('One list for the shelf, one slip per order')}</h2>
        <div className="mailTable">
          <table>
            <thead>
              <tr>
                {['Order number', 'Item', 'Quantity'].map((s) => (
                  <th key={s}>{tr(s)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordersSample.rows.slice(0, 3).map(([id, name, , qty], i) => (
                <tr key={i}>
                  <td>{id}</td>
                  <td>{name}</td>
                  <td>{qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mailSamples">
          <div>
            <b>{tr('Pick list')}</b>
            <br />3 × TT-04
            <br />1 × NB-01
          </div>
          <div>
            <b>{tr('Packing slips')}</b>
            <br />
            1001 · 2 × TT-04
            <br />1 × NB-01
            <hr />
            1002 · 1 × TT-04
          </div>
        </div>
        <p className="mailNote">{tr('Use the same order number on every item row.')}</p>
      </div>
    </SheetStart>
  )
}

const message = (e: unknown) =>
  errorText(e instanceof Error ? e.message : 'Download failed. Try again.')
function Editor({ source, close }: EditorProps) {
  const [index, pick] = useState(0)
  const sheet = source.sheets[index]
  const [mapping, map] = useState(() => columns(sheet.head))
  const [filter, toggle] = useState(true)
  const [opts, set] = useState<Settings>({
    stock: locale === 'en' ? 'Letter' : 'A4',
    mode: 'Both documents',
    store: '',
    note: '',
    address: true,
  })
  const [busy, wait] = useState(false)
  const [zoom, enlarge] = useState(false)
  const [page, go] = useState(0)
  const [error, fail] = useState('')
  const [plan, show] = useState<Plan>()
  const result = useMemo(() => {
    try {
      return { batch: pack(sheet, mapping, filter) }
    } catch (e) {
      return { error: message(e) }
    }
  }, [sheet, mapping, filter])
  const batch = result.batch
  useLayoutEffect(() => {
    show(undefined)
    fail('')
    go(0)
    if (!batch) return
    let live = true
    const timer = setTimeout(async () => {
      try {
        const { fontMeasure } = await import('./addressPdf')
        const measure = await fontMeasure()
        if (live) show(paginate(batch, opts, measure, tr))
      } catch (e) {
        if (live) fail(message(e))
      }
    }, 100)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [batch, opts])
  const access = useResultAccess(plan ? source.file : undefined, !source.file, '', 0, async () =>
    source.file
      ? { file: source.file, sep: JSON.stringify([index, mapping, filter, opts]) }
      : undefined,
  )
  const p = plan?.pages[page]
  function dropdown(label: string, options: string[], value: number, change: (i: number) => void) {
    return (
      <label key={label}>
        {tr(label)}
        <Dropdown
          label={tr(label)}
          value={String(value)}
          options={options.map((label, i) => ({ value: String(i), label }))}
          onChange={(i) => change(+i)}
        />
      </label>
    )
  }
  function field(key: keyof Mapping) {
    return dropdown(fields[key], [tr('Not used'), ...sheet.head], mapping[key] + 1, (i) =>
      map({ ...mapping, [key]: i - 1 }),
    )
  }
  function setting(k: 'mode' | 'stock', title: string, options: string[]) {
    return dropdown(title, options.map(tr), options.indexOf(opts[k]), (i) =>
      set({ ...opts, [k]: options[i] }),
    )
  }
  async function download(list = false) {
    if (!batch || busy || (!plan && !list)) return
    wait(true)
    fail('')
    try {
      const identity = access.identity
      if (list) await save('pick-list.csv', csv(pickTable(batch)), 'text/csv', identity)
      else {
        const { packingPDF } = await import('./packingPdf')
        await save(
          opts.mode === 'Pick list' ? 'pick-list.pdf' : 'packing-slips.pdf',
          await packingPDF(plan!),
          'application/pdf',
          identity,
        )
      }
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="mailEditor packing">
      <div className="mailRow">
        <strong>
          <FileSpreadsheet size={18} />
          {source.file?.name || tr('Free sample')}
        </strong>
        <button className="link" disabled={busy} onClick={close}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      <fieldset className="mailGrid" disabled={busy}>
        <div className="mailSettings">
          {source.sheets.length > 1 &&
            dropdown(
              'Sheet',
              source.sheets.map((s) => s.sheet),
              index,
              (i) => {
                pick(i)
                map(columns(source.sheets[i].head))
              },
            )}
          <div className="mailPair">
            {field('order')}
            {field('qty')}
            {field('item')}
            {field('sku')}
          </div>
          <details>
            <summary>
              {tr('Variant and shipping columns')} <ChevronDown size={16} />
            </summary>
            <div className="mailPair">
              {(Object.keys(fields) as (keyof Mapping)[]).slice(4).map(field)}
            </div>
          </details>
          <label className="option">
            <input type="checkbox" checked={filter} onChange={(e) => toggle(e.target.checked)} />
            {tr('Skip closed and partial orders')}
          </label>
          <div className="mailNote">
            {tr(
              'Checks English status columns. Review cancellations, refunds and shipped items before printing.',
            )}
          </div>
          <div className="mailPair">
            {setting('mode', 'Documents', ['Both documents', 'Packing slips', 'Pick list'])}
            {setting('stock', 'Paper size', Object.keys(stocks))}
          </div>
          <label>
            {tr('Store name')}
            <input
              type="text"
              value={opts.store}
              maxLength={65}
              onChange={(e) => set({ ...opts, store: e.target.value })}
            />
          </label>
          {opts.mode !== 'Pick list' && (
            <>
              <label>
                {tr('Note on each slip')}
                <input
                  type="text"
                  value={opts.note}
                  maxLength={150}
                  onChange={(e) => set({ ...opts, note: e.target.value })}
                />
              </label>
              <label className="option">
                <input
                  type="checkbox"
                  checked={opts.address}
                  onChange={(e) => set({ ...opts, address: e.target.checked })}
                />
                {tr('Include shipping details')}
              </label>
            </>
          )}
        </div>
        <section className="mailOutput">
          {access.gate(
            <p>
              {tr('Limited preview')} · {sheet.rows.length} {tr('Rows')}
            </p>,
          ) || (
            <>
              {batch && (
                <div className="mailCounts">
                  <b>
                    {tr('Orders')} · {batch.orders.length}
                  </b>
                  <span>
                    {tr('Units')} · {batch.units}
                  </span>
                  <span>
                    {tr('Pages')} · {plan?.pages.length ?? '…'}
                  </span>
                </div>
              )}
              {batch && !!(batch.skipped.length || batch.skippedLines) && (
                <div className="mailWarning">
                  {batch.skipped.length > 0 && (
                    <details open={batch.skipped.length <= 5}>
                      <summary>
                        {tr('Orders skipped')} · {batch.skipped.length}
                      </summary>
                      {batch.skipped.join(', ')}
                    </details>
                  )}
                  {batch.skippedLines > 0 && (
                    <div>
                      {tr('Other lines skipped')} · {batch.skippedLines}
                    </div>
                  )}
                </div>
              )}
              {!filter && (
                <div className="mailWarning">
                  {tr('All rows included. Check quantities before shipping.')}
                </div>
              )}
              {(error || result.error) && (
                <div ref={toolAlert} role="alert" className="redError">
                  {error || result.error}
                </div>
              )}
              {!error && batch && !plan && <p role="status">{tr('Preparing preview…')}</p>}
              {plan && p && (
                <>
                  <div className="mailRow">
                    <strong>
                      {p.order ? tr('Packing slip') + ' · ' + p.order : tr('Pick list')}
                    </strong>
                    <div className="mailNav">
                      <button
                        aria-label={tr(zoom ? 'Zoom out' : 'Zoom in')}
                        onClick={() => enlarge(!zoom)}
                      >
                        {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
                      </button>
                      <button
                        aria-label={tr('Previous page')}
                        disabled={!page}
                        onClick={() => go(page - 1)}
                      >
                        <ChevronLeft size={17} />
                      </button>
                      {page + 1} / {plan.pages.length}
                      <button
                        aria-label={tr('Next page')}
                        disabled={page === plan.pages.length - 1}
                        onClick={() => go(page + 1)}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </div>
                  <div key={page} className={zoom ? 'mailPreview packLarge' : 'mailPreview'}>
                    <svg
                      viewBox={'0 0 ' + p.w + ' ' + p.h}
                      width={p.w}
                      height={p.h}
                      role="img"
                      aria-label={tr('Print preview')}
                    >
                      {p.rules.map((y, i) => (
                        <line
                          key={i}
                          x1={plan.pad}
                          x2={p.w - plan.pad}
                          y1={y}
                          y2={y}
                          stroke="#b2bbc4"
                        />
                      ))}
                      {p.boxes.map((y, i) => (
                        <rect
                          key={i}
                          x={plan.pad}
                          y={y}
                          width={10}
                          height={10}
                          fill="none"
                          stroke="#566575"
                        />
                      ))}
                      {p.lines.map((l, i) => (
                        <text
                          key={i}
                          x={l.x}
                          y={l.y}
                          textLength={l.width}
                          lengthAdjust="spacingAndGlyphs"
                          fontFamily="Arial,sans-serif"
                          fontSize={l.size}
                          fontWeight={l.bold ? 700 : 400}
                        >
                          {l.text}
                        </text>
                      ))}
                    </svg>
                  </div>
                </>
              )}
              <button className="btn" disabled={!plan || busy} onClick={() => download()}>
                <Download />
                {tr(busy ? 'Preparing download…' : 'Download PDF')}
              </button>
              <button className="link" disabled={!plan || busy} onClick={() => download(true)}>
                <Download size={16} />
                {tr('Download pick list CSV')}
              </button>
              <span className="mailNote">
                {tr('PDF and CSV count as one batch with the same settings.')}
              </span>
            </>
          )}
        </section>
      </fieldset>
    </div>
  )
}
