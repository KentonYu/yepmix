import { useState, useRef, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Download, ArrowRight } from 'lucide-react'
import {
  analyze,
  initial,
  fields,
  names,
  optional,
  type Mode,
  type Options,
  type Report,
  type Table,
} from './financeReports'
import { SheetStart, type EditorProps } from './SheetStart'
import { Dropdown } from './Dropdown'
import { tr, locale, errorText } from './i18n'
import { save } from './download'
import './reports.css'

const examples = {
  aging: {
    sheet: 'CSV',
    head: ['Customer', 'Invoice', 'Due date', 'Balance due', 'Currency'],
    rows: [
      ['Elm', '0042', '2026-01-20', '550.00', 'USD'],
      ['Elm', '0043', '2026-03-10', '90.30', 'USD'],
      ['North', '0072', '2026-04-15', '720.00', 'USD'],
      ['North', '0074', '2026-03-16', '-20.00', 'USD'],
    ],
  },
  categories: {
    sheet: 'CSV',
    head: ['Date', 'Description', 'Amount', 'Currency'],
    rows: [
      ['2026-03-10', 'Adobe Creative', '-24.99', 'USD'],
      ['2026-03-11', 'FedEx Express', '-60.00', 'USD'],
      ['2026-03-12', 'Shopify payout', '894.20', 'USD'],
      ['2026-03-15', 'Print shop', '-50.00', 'USD'],
    ],
  },
  duplicates: {
    sheet: 'CSV',
    head: ['Payee', 'Date', 'Amount', 'Invoice', 'Payment ID'],
    rows: [
      ['Elm', '2026-03-10', '350.00', '001', 'TX1'],
      ['Elm', '2026-03-12', '350.00', '001', 'TX2'],
      ['North', '2026-03-14', '129.00', '082', 'TX3'],
    ],
  },
}
const hints = {
  aging: 'Use open balances as of the report date. Credits stay separate.',
  categories: 'The first matching keyword wins. Review unmatched rows before posting.',
  duplicates: 'Check flagged payments against your records. No rows are removed.',
}
const prompts = {
  aging: 'Choose open invoices',
  categories: 'Choose bank transactions',
  duplicates: 'Choose payments',
}
function defaults(head: string[], sample: boolean) {
  const d = new Date()
  return initial(
    head,
    sample
      ? '2026-03-31'
      : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    [
      tr('Software') + ' = adobe,microsoft,github',
      tr('Shipping') + ' = fedex,dhl,ups ground' + (locale === 'zh' ? ',顺丰,京东物流' : ''),
      tr('Sales') + ' = shopify,stripe,etsy',
      tr('Travel') + ' = uber,lyft,hotel' + (locale === 'zh' ? ',滴滴,酒店,铁路' : ''),
    ].join('\n'),
  )
}
function workbook(tables: Table[]) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const worker = new Worker(new URL('./report.worker.ts', import.meta.url), { type: 'module' })
    function finish(bytes?: ArrayBuffer) {
      clearTimeout(timer)
      worker.terminate()
      if (bytes) resolve(bytes)
      else reject(Error())
    }
    const timer = setTimeout(() => finish(), 60000)
    worker.onerror = () => finish()
    worker.onmessage = (e) => finish(e.data)
    worker.postMessage(tables.map((t) => ({ ...t, name: tr(t.name), head: t.head.map(tr) })))
  })
}
const format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function Preview({ table }: { table: Table }) {
  const [query, search] = useState('')
  const [page, go] = useState(0)
  const rows = table.rows.filter(
    (row) => !query || row.some((v) => String(v).toLowerCase().includes(query.toLowerCase())),
  )
  const pages = Math.max(1, Math.ceil(rows.length / 25))
  return (
    <>
      <div className="reportBar">
        <input
          type="search"
          aria-label={tr('Search results')}
          placeholder={tr('Search results')}
          value={query}
          onChange={(e) => {
            search(e.target.value)
            go(0)
          }}
        />
        {pages > 1 && (
          <div className="reportPages">
            <button disabled={!page} onClick={() => go(page - 1)} aria-label={tr('Previous page')}>
              <ChevronLeft />
            </button>
            {page + 1} / {pages}
            <button
              disabled={page + 1 >= pages}
              onClick={() => go(page + 1)}
              aria-label={tr('Next page')}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className="reportScroll">
        <table>
          <thead>
            <tr>
              {table.head.map((h, i) => (
                <th key={i}>{tr(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 25, page * 25 + 25).map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j} data-label={tr(table.head[j])}>
                    {table.money.includes(j) ? format.format(Number(v)) : v === '' ? '—' : v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p role="status">{tr('No matches')}</p>}
    </>
  )
}
function Editor({ mode, source, close }: EditorProps & { mode: Mode }) {
  const [sheetNo, switchSheet] = useState(0)
  const sheet = source.sheets[sheetNo]
  const [o, set] = useState(() => defaults(sheet.head, !source.file))
  const [report, show] = useState<Report>()
  const [tab, select] = useState(0)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const result = useRef<HTMLDivElement>(null)
  function update(patch: Partial<Options>) {
    set({ ...o, ...patch })
    show(undefined)
    fail('')
  }
  function run() {
    try {
      show(analyze(mode, sheet, o, tr))
      fail('')
      select(0)
      requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'start' }))
    } catch (e) {
      fail(errorText((e as Error).message))
    }
  }
  async function download() {
    if (!report || busy) return
    wait(true)
    fail('')
    try {
      await save(
        mode + '.xlsx',
        await workbook(report.tables),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        { sample: !source.file },
      )
    } catch {
      fail(tr('Download failed. Try again.'))
    } finally {
      wait(false)
    }
  }
  function choice(
    label: string,
    values: string[],
    value: number,
    change: (v: number) => void,
    empty?: string,
  ) {
    return (
      <div key={label}>
        <span>{tr(label)}</span>
        <Dropdown
          label={tr(label)}
          disabled={busy}
          value={String(value)}
          onChange={(v) => change(+v)}
          options={[
            ...(empty ? [{ value: '-1', label: tr(empty) }] : []),
            ...values.map((label, i) => ({ value: String(i), label })),
          ]}
        />
      </div>
    )
  }
  return (
    <section className="reports">
      <div className="reportBar">
        <strong>
          {source.file?.name ?? tr('Free sample')} · {sheet.rows.length} {tr('Rows')}
        </strong>
        <button disabled={busy} className="link" onClick={close}>
          {tr('Start over')}
        </button>
      </div>
      <fieldset disabled={busy}>
        <div className="reportFields">
          {source.sheets.length > 1 &&
            choice(
              'Worksheet',
              source.sheets.map((s) => s.sheet),
              sheetNo,
              (i) => {
                switchSheet(i)
                update(defaults(source.sheets[i].head, false))
              },
            )}
          {mode === 'categories' &&
            choice(
              'Amount format',
              [tr('Signed amount'), tr('Debit') + ' / ' + tr('Credit')],
              +o.split,
              (v) => update({ split: !!v }),
            )}
          {fields(mode, o.split).map((f) =>
            choice(
              names[f],
              sheet.head,
              o.map[f] ?? -1,
              (v) => update({ map: { ...o.map, [f]: v } }),
              optional(mode, f) ? (f === 'currency' ? 'Single currency' : 'Skip') : 'Choose column',
            ),
          )}
          {choice('Decimal separator', ['1234.56', '1234,56'], +o.comma, (v) =>
            update({ comma: !!v }),
          )}
          {mode !== 'categories' &&
            choice(
              'Date format',
              ['YYYY-MM-DD · MM/DD/YYYY', 'YYYY-MM-DD · DD/MM/YYYY'],
              +o.dayFirst,
              (v) => update({ dayFirst: !!v }),
            )}
          {mode === 'aging' && (
            <label>
              {tr('As of')}
              <input
                type="date"
                value={o.asOf}
                onChange={(e) => update({ asOf: e.target.value })}
              />
            </label>
          )}
          {mode === 'duplicates' && (
            <label>
              {tr('Days apart')}
              <input
                type="number"
                min="0"
                max="90"
                value={Number.isNaN(o.window) ? '' : o.window}
                onChange={(e) => update({ window: e.target.valueAsNumber })}
              />
            </label>
          )}
        </div>
        {mode === 'categories' && (
          <label>
            {tr('Category = keyword, keyword')}
            <textarea
              value={o.rules}
              maxLength={6000}
              rows={5}
              onChange={(e) => update({ rules: e.target.value })}
            />
          </label>
        )}
        <p>
          {tr(hints[mode])} {tr('Use plain amounts without thousands separators.')}
        </p>
        {!report && (
          <button className="btn" onClick={run}>
            {tr('Preview report')}
            <ArrowRight />
          </button>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="redError">
          {error}
        </p>
      )}
      <div ref={result} className="reportAnchor">
        {report && (
          <>
            <div className="reportBar">
              <div className="reportTabs">
                {report.tables.map((t, i) => (
                  <button key={i} aria-pressed={tab === i} onClick={() => select(i)}>
                    {tr(t.name)} · {t.rows.length}
                  </button>
                ))}
              </div>
              <button className="btn" disabled={busy} onClick={download}>
                <Download />
                {tr(busy ? 'Preparing…' : 'Download full report')} · XLSX
              </button>
            </div>
            <Preview key={tab} table={report.tables[tab]} />
          </>
        )}
      </div>
    </section>
  )
}
export function FinanceReports({
  mode,
  onActive,
}: {
  mode: Mode
  onActive: (active: boolean) => void
}) {
  const Form = useMemo(() => (props: EditorProps) => <Editor {...props} mode={mode} />, [mode])
  const sample = examples[mode]
  return (
    <SheetStart
      isoDates
      onActive={onActive}
      Editor={Form}
      sample={sample}
      filename={mode + '-template.csv'}
      prompt={prompts[mode]}
      limit="Use 1 to 10,000 rows per sheet."
    >
      <div className="example mailExample">
        <h2>{tr('Free sample')}</h2>
        <div className="mailTable">
          <table>
            <thead>
              <tr>
                {sample.head.map((h) => (
                  <th key={h}>{tr(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sample.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>{tr(hints[mode])}</p>
      </div>
    </SheetStart>
  )
}
