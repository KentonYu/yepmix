import { toolAlert } from './usage'
import { useResultAccess } from './ResultAccess'
import { useRef, useState, useMemo, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Download, ArrowRight } from 'lucide-react'
import type { Table, Report } from './financeReports'
import type { Sheet } from './mailMerge'
import { SheetStart, type EditorProps } from './SheetStart'
import { Dropdown } from './Dropdown'
import { tr, locale, errorText } from './i18n'
import { save } from './download'
import './reports.css'

// Imported column names are data, even when a header matches a translation key.
function header(t: Table, i: number) {
  return t.rawColumns?.includes(i) ? t.head[i] : tr(t.head[i])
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
    worker.postMessage(
      tables.map((t) => ({ ...t, name: tr(t.name), head: t.head.map((_, i) => header(t, i)) })),
    )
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
              {table.head.map((_, i) => (
                <th key={i}>{header(table, i)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 25, page * 25 + 25).map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j} data-label={header(table, j)}>
                    {v === '' ? '—' : table.money.includes(j) ? format.format(Number(v)) : v}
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

type Choice = (
  label: string,
  values: string[],
  value: number,
  change: (v: number) => void,
  empty?: string,
) => ReactNode
export type Setup<T> = {
  mode: string
  sample: Sheet
  hint: string
  customFormat?: boolean
  guidance?: string
  summary?: (report: Report) => ReactNode
  prompt: string
  defaults: (head: string[], sample: boolean) => T
  analyze: (sheet: Sheet, o: T) => Report
  controls: (o: T, update: (patch: Partial<T>) => void, sheet: Sheet, choice: Choice) => ReactNode
}
function Editor<T extends object>({ source, close, config }: EditorProps & { config: Setup<T> }) {
  const { mode, defaults, analyze, controls, hint } = config
  const [sheetNo, switchSheet] = useState(0)
  const sheet = source.sheets[sheetNo]
  const [o, set] = useState(() => defaults(sheet.head, !source.file))
  const [report, show] = useState<Report>()
  const access = useResultAccess(report ? source.file : undefined, !source.file, '', 0, async () =>
    report ? { file: new Blob([await workbook(report.tables)]) } : undefined,
  )
  const detail = report?.tables.find((t) => t.name === 'Details' && t.rows.length > 1)
  const [tab, select] = useState(0)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const result = useRef<HTMLDivElement>(null)
  function update(patch: Partial<T>) {
    set({ ...o, ...patch })
    show(undefined)
    fail('')
  }
  function run() {
    try {
      show(analyze(sheet, o))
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
        access.identity,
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
          {controls(o, update, sheet, choice)}
        </div>
        <p>
          {tr(hint)} {config.guidance && tr(config.guidance)}{' '}
          {!config.customFormat && tr('Use plain amounts without thousands separators.')}
        </p>
        {!report && (
          <button className="btn" onClick={run}>
            {tr('Process report')}
            <ArrowRight />
          </button>
        )}
      </fieldset>
      {error && (
        <p ref={toolAlert} role="alert" className="redError">
          {error}
        </p>
      )}
      <div ref={result} className="reportAnchor">
        {report &&
          (!access.full ? (
            access.gate(
              <div className="partialResult">
                <p>
                  {report.count} {tr('Rows')} · {tr('Limited preview')}
                </p>
                {detail && (
                  <div className="reportScroll">
                    <table>
                      <thead>
                        <tr>
                          {detail.head.map((_, i) => (
                            <th key={i}>{header(detail, i)}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {detail.rows.slice(0, Math.min(3, detail.rows.length - 1)).map((row, i) => (
                          <tr key={i}>
                            {row.map((v, j) => (
                              <td key={j}>
                                {v === ''
                                  ? '—'
                                  : detail.money.includes(j)
                                    ? format.format(Number(v))
                                    : v}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>,
            )
          ) : (
            <>
              {config.summary?.(report)}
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
          ))}
      </div>
    </section>
  )
}

export function SheetReport<T extends object>({
  config,
  onActive,
}: {
  config: Setup<T>
  onActive: (active: boolean) => void
}) {
  const Form = useMemo(
    () => (props: EditorProps) => <Editor {...props} config={config} />,
    [config],
  )
  const { mode, sample, hint, prompt } = config
  return (
    <SheetStart
      isoDates
      onActive={onActive}
      Editor={Form}
      sample={sample}
      filename={mode + '-template.csv'}
      prompt={prompt}
      limit="Use 1 to 10,000 rows per sheet."
    >
      <div className="example mailExample sheetSample">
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
        <p>{tr(hint)}</p>
        {config.guidance && <p>{tr(config.guidance)}</p>}
      </div>
    </SheetStart>
  )
}
