import { toolAlert } from './usage'
import { useResultAccess, sourceFiles } from './ResultAccess'
import { useEffect, useState, useRef, useMemo } from 'react'
import {
  CloudUpload,
  Files,
  ShieldCheck,
  Download,
  X,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Dropdown } from './Dropdown'
import { tr, locale } from './i18n'
import { save } from './download'
import { initial, sheets, type Options, type Grid } from './pdfTables'
import type { readTables } from './pdfTableReader'
import { PdfAreas, templates, persist } from './PdfAreas'
import { warnings, invoiceFields, bankFields, type Mode, type Areas } from './pdfFinance'

type Batch = Awaited<ReturnType<typeof readTables>> & { files: File[]; sample: boolean }
const languages = {
  eng: 'English',
  deu: 'Deutsch',
  fra: 'Français',
  spa: 'Español',
  jpn: '日本語',
  chi_sim: '简体中文',
}
const code = { en: 'eng', de: 'deu', es: 'spa', fr: 'fra', ja: 'jpn', zh: 'chi_sim' }
function option(
  label: string,
  items: Record<string, string>,
  selected: string,
  choose: (v: string) => void,
) {
  return (
    <label>
      {tr(label)}
      <Dropdown
        label={tr(label)}
        value={selected}
        onChange={choose}
        options={Object.entries(items).map(([value, name]) => ({ value, label: tr(name) }))}
      />
    </label>
  )
}
function check(label: string, checked: boolean, change: (v: boolean) => void) {
  return (
    <label className="option">
      <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} />
      {tr(label)}
    </label>
  )
}
function example(mode: Mode) {
  if (mode !== 'tables') {
    const inv = mode === 'invoice'
    const rows = inv
      ? [
          ['Studio North', 'INV-001', '1,260.00'],
          ['West Paper Co.', 'INV-002', '84.00'],
        ]
      : [
          ['04-02', 'Transfer', '', '500.00'],
          ['04-04', 'Office supplies', '25.00', ''],
          ['04-11', 'Rent', '475.00', ''],
        ]
    return (
      <div className="example mailExample">
        <h2>{tr(inv ? 'One row per invoice' : 'Transactions by date')}</h2>
        <div className="mailTable">
          <table>
            <thead>
              <tr>
                {(inv ? ['Supplier', 'Invoice number', 'Total'] : bankFields.slice(0, 4)).map(
                  (s) => (
                    <th key={s}>{tr(s)}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mailNote">
          {tr(
            inv
              ? 'Use one invoice per page. Review missing fields and check totals before exporting.'
              : 'Include a date and amount or debit and credit headers. Check the transactions against each statement.',
          )}
        </p>
      </div>
    )
  }
  return (
    <div className="example mailExample">
      <h2>{tr('From PDF rows to one workbook')}</h2>
      <div className="mailTable">
        <table>
          <thead>
            <tr>
              {['Code', 'Description', 'Qty', 'Amount'].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {['Folder', 'Ink cartridge', 'Pen set', 'Notebooks'].map((v, i) => (
              <tr key={v}>
                <td>{'0000' + (i + 1)}</td>
                <td>{v}</td>
                <td>{i + 1}</td>
                <td>{['4.80', '36.00', '19.50', '1,240.00'][i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mailNote">
        {tr(
          'Combine matching headers or keep each table on its own sheet. Review and edit cells before export.',
        )}
      </p>
    </div>
  )
}
export function PdfTables({
  onActive,
  mode = 'tables',
}: {
  mode?: Mode
  onActive: (b: boolean) => void
}) {
  const [batch, show] = useState<Batch>()
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [ocr, toggle] = useState(false)
  const [lang, choose] = useState<string>(code[locale])
  const [gap, adjust] = useState('0.85')
  const [drag, hover] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)
  useEffect(() => {
    if (mode === 'tables' && location.hash === '#sample') void load()
    return () => task.current?.abort()
  }, [])
  const [list, update] = useState(() => templates(mode))
  const [method, pick] = useState('auto')
  const [editing, edit] = useState<{ files: File[]; sample: boolean }>()
  const selected = list[Number(method)]
  function remove() {
    const next = list.filter((t) => t !== selected)
    try {
      persist(mode, next)
      update(next)
      pick('auto')
    } catch {
      fail(tr('Could not save in this browser.'))
    }
  }
  async function load(files?: File[], areas?: Areas, sample = !files) {
    if (busy || files?.length === 0) return
    const control = new AbortController()
    task.current = control
    const signal = control.signal
    let index = 0
    wait(tr('Opening files…'))
    fail('')
    try {
      const demo = files ? null : await import('./pdfTableSample')
      const sources =
        files ?? (await (mode === 'tables' ? demo!.examples() : demo!.financeExamples(mode)))
      if (!areas && method !== 'auto') {
        const { limits } = await import('./stamp')
        limits(sources)
        signal.throwIfAborted()
        edit({ files: sources, sample })
        onActive(true)
        return
      }
      const { readTables } = await import('./pdfTableReader')
      signal.throwIfAborted()
      const result = await Promise.race([
        readTables(
          sources,
          ocr ? lang : '',
          +gap,
          signal,
          (i, n, t, scan) => {
            if (signal.aborted) return
            index = i
            wait(
              (scan ? tr('Loading local OCR…') : tr('Reading pages…')) +
                ' ' +
                (i + 1) +
                ' / ' +
                sources.length +
                (n ? ' · ' + n + ' / ' + t : ''),
            )
          },
          mode,
          areas,
        ),
        new Promise<never>((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('Cancel')), { once: true }),
        ),
      ])
      if (!result.grids.length) {
        fail(
          tr(
            mode === 'tables'
              ? 'No aligned tables found. Try closer columns or enable OCR for scans.'
              : mode === 'bank'
                ? 'No transactions found. Include the headers or try PDF Tables to Excel.'
                : 'No invoices found. Select fields or enable OCR.',
          ),
        )
        return
      }
      edit(undefined)
      show({ ...result, files: sources, sample })
      onActive(true)
    } catch (e) {
      if (!signal.aborted)
        fail(
          (files?.[index] ? files[index].name + ' · ' : '') +
            tr(
              e instanceof Error && e.constructor === Error
                ? e.message
                : 'Could not process the PDF.',
            ),
        )
    } finally {
      wait('')
      task.current = null
    }
  }
  if (editing)
    return (
      <>
        {error && (
          <div ref={toolAlert} role="alert" className="redError">
            {error}
          </div>
        )}
        {busy && (
          <div role="status" className="mailRow">
            {busy}
            <button className="link" onClick={() => task.current?.abort()}>
              {tr('Cancel')}
            </button>
          </div>
        )}
        <div hidden={!!busy}>
          <PdfAreas
            files={editing.files}
            mode={mode}
            list={list}
            template={selected}
            update={(next, name) => {
              update(next)
              pick(String(next.findIndex((t) => t.name === name)))
            }}
            close={() => {
              edit(undefined)
              fail('')
              onActive(false)
            }}
            apply={(a) => void load(editing.files, a, editing.sample)}
          />
        </div>
      </>
    )
  if (batch)
    return (
      <Review
        batch={batch}
        mode={mode}
        close={() => {
          show(undefined)
          onActive(false)
        }}
      />
    )
  return (
    <div className="task excelPdf">
      <div className="panel">
        <input
          hidden
          ref={input}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          disabled={!!busy}
          onChange={(e) => {
            void load(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <div
          className={'drop' + (drag ? ' dragging' : '')}
          onDragOver={(e) => {
            e.preventDefault()
            hover(true)
          }}
          onDragLeave={() => hover(false)}
          onDrop={(e) => {
            e.preventDefault()
            hover(false)
            void load(Array.from(e.dataTransfer.files))
          }}
          onClick={() => input.current?.click()}
        >
          <CloudUpload size={43} />
          <h2>{tr('Drop PDFs here')}</h2>
          <div className="actions">
            <button className="btn" disabled={!!busy}>
              <Files />
              {tr('Choose PDFs')}
            </button>
            <button
              className="link"
              disabled={!!busy}
              onClick={(e) => {
                e.stopPropagation()
                void load()
              }}
            >
              {tr('Try a sample')}
            </button>
          </div>
          <div className="limits">{tr('50 PDFs · 100 MB · 300 pages total')}</div>
        </div>
        {busy ? (
          <div role="status" className="mailRow">
            {busy}
            <button className="link" onClick={() => task.current?.abort()}>
              {tr('Cancel')}
            </button>
          </div>
        ) : (
          <>
            <div className="mailRow">
              <span className="trust">
                <ShieldCheck size={16} />
                {tr('Processed locally')}
              </span>
            </div>
            <div className="mailSettings">
              <label>
                {tr('Extraction method')}
                <Dropdown
                  label={tr('Extraction method')}
                  value={method}
                  onChange={pick}
                  options={[
                    { value: 'auto', label: tr('Automatic') },
                    { value: 'area', label: tr('Select area') },
                    ...list.map((t, i) => ({ value: String(i), label: t.name })),
                  ]}
                />
              </label>
              {selected && (
                <button className="link" onClick={remove}>
                  {tr('Delete template')}
                </button>
              )}
              {method !== 'auto' && (
                <span className="mailNote">
                  {tr('Choose PDFs to preview the selection and adjust it before extraction.')}
                </span>
              )}
              {mode !== 'invoice' &&
                option(
                  'Column spacing',
                  { '0.45': 'Tight', '0.85': 'Standard', '1.5': 'Wide' },
                  gap,
                  adjust,
                )}
              {check('Use local OCR on missed pages', ocr, toggle)}
              {ocr && (
                <>
                  {option('Text language', languages, lang, choose)}
                  <div className="mailNote">
                    {tr(
                      'OCR checks the first 10 pages without detected tables. Verify every value.',
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
        {error && (
          <div ref={toolAlert} role="alert" className="redError">
            {error}
          </div>
        )}
      </div>
      {example(mode)}
    </div>
  )
}
const perPage = 20
function Review({ batch, close, mode }: { batch: Batch; mode: Mode; close: () => void }) {
  const [tables, set] = useState(batch.grids)
  const [idx, select] = useState(0)
  const [start, scroll] = useState(0)
  const finance = mode !== 'tables',
    inv = mode === 'invoice'
  const [opts, configure] = useState<Options>(
    finance
      ? {
          ...initial,
          numbers: !batch.sample && ['de', 'fr', 'es'].includes(locale) ? '1.234,56' : '1,234.56',
        }
      : initial,
  )
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [src, preview] = useState('')
  const [zoom, enlarge] = useState(false)
  const table = tables[idx]
  const file = batch.files[table.source]
  const writer = useRef<Worker | null>(null)
  useEffect(() => () => writer.current?.terminate(), [])
  useEffect(() => {
    const c = new AbortController()
    preview('')
    async function draw() {
      const { renderPage } = await import('./stampPreview')
      const bytes = new Uint8Array(await file.arrayBuffer())
      c.signal.throwIfAborted()
      const image = await renderPage(bytes, table.page, c.signal)
      if (!c.signal.aborted) preview(image)
    }
    draw().catch(() => {
      if (!c.signal.aborted) preview('failed')
    })
    return () => c.abort()
  }, [file, table.page])
  function change(patch: Partial<Grid>) {
    const next = tables.slice()
    next[idx] = { ...table, ...patch }
    set(next)
  }
  function update(patch: Partial<Options>) {
    configure({ ...opts, ...patch })
  }
  function choose(v: string) {
    select(+v)
    scroll(0)
  }
  const result = useMemo(() => {
    try {
      return {
        groups: sheets(
          tables,
          batch.files.map((f) => f.name),
          opts,
          inv ? 4 : finance ? 2 : 0,
        ),
      }
    } catch (e) {
      return { error: tr(e instanceof Error ? e.message : 'Could not process the PDF.') }
    }
  }, [tables, opts, batch, finance, inv])
  const issues = useMemo(
    () => tables.map((g) => (g.include ? warnings(g, mode, opts.numbers) + (g.uncertain || 0) : 0)),
    [tables, mode, opts.numbers],
  )
  const flagged = issues.filter(Boolean).length
  const groups = result.groups
  const downloads = groups?.reduce((n, g) => n + g.rows.length, 0) ?? 0
  const source = useMemo(() => (batch.sample ? undefined : sourceFiles(batch.files)), [batch])
  const access = useResultAccess(downloads ? source : undefined, batch.sample)
  async function download(csv = false) {
    if (!groups || busy) return
    wait(true)
    fail('')
    try {
      const filename = inv ? 'invoices' : finance ? 'transactions' : 'pdf-tables'
      if (csv) {
        const { financeCsv } = await import('./pdfFinanceCsv')
        await save(filename + '.csv', financeCsv(groups), 'text/csv;charset=utf-8', access.identity)
        return
      }
      const w = (writer.current = new Worker(new URL('./pdfTableBook.worker.ts', import.meta.url), {
        type: 'module',
      }))
      const bytes = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
        w.onerror = () => reject(Error())
        w.onmessage = (e) => (e.data ? resolve(e.data) : reject(Error()))
        w.postMessage(groups)
      })
      await save(
        filename + '.xlsx',
        bytes,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        access.identity,
      )
    } catch {
      fail(tr('Download failed. Try again.'))
    } finally {
      writer.current?.terminate()
      writer.current = null
      wait(false)
    }
  }
  if (!access.full)
    return (
      <section className="mailEditor excelPdf">
        <button className="link" onClick={close}>
          {tr('Start over')}
        </button>
        {access.gate(
          <p>
            {batch.files.length} {tr('Files')} · {downloads} {tr('Rows')} · {tr('Limited preview')}
          </p>,
        )}
      </section>
    )
  const first = table.rows.findIndex((_, i) => !table.skip.includes(i))
  return (
    <div className="mailEditor excelPdf">
      <div className="mailRow">
        <strong>
          {batch.sample ? tr('Free sample') : tr('PDF files')} · {batch.files.length}　{tr('Pages')}{' '}
          · {batch.total}　{tr(inv ? 'Invoices' : 'Tables')} · {tables.length}
        </strong>
        <button className="link" disabled={busy} onClick={close}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      {batch.skipped.length > 0 && (
        <details className="mailWarning">
          <summary>
            {tr(finance ? 'Pages without records' : 'Pages without a table')} ·{' '}
            {batch.skipped.length}
          </summary>
          {batch.skipped.map(({ source, page }, i) => (
            <div key={i}>
              {batch.files[source].name} · {page + 1}
            </div>
          ))}
        </details>
      )}
      {batch.scanned > 0 && (
        <p className="mailWarning">{tr('Local OCR can miss text. Review the result manually.')}</p>
      )}
      {flagged > 0 && (
        <div className="mailWarning">
          {tr('Check flagged records before export.')} · {flagged}{' '}
          <button
            className="link"
            onClick={() => {
              const next = issues.findIndex((v, i) => v && i > idx)
              choose(String(next < 0 ? issues.findIndex(Boolean) : next))
            }}
          >
            {tr('Next warning')}
          </button>
        </div>
      )}
      <fieldset disabled={busy} className="mailGrid">
        <div className="mailSettings">
          <div className="extractChoice">
            {option(
              inv ? 'Invoice' : 'Table',
              Object.fromEntries(
                tables.map((g, i) => [
                  i,
                  i +
                    1 +
                    ' · ' +
                    batch.files[g.source].name +
                    ' · ' +
                    tr('Pages') +
                    ' ' +
                    (g.page + 1) +
                    (g.ocr ? ' · OCR' : '') +
                    (issues[i] ? ' ⚠' : '') +
                    (g.include ? '' : ' ×'),
                ]),
              ),
              String(idx),
              choose,
            )}
            <div className="mailNav">
              <button
                aria-label={tr('Previous table')}
                disabled={!idx}
                onClick={() => choose(String(idx - 1))}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                aria-label={tr('Next table')}
                disabled={idx === tables.length - 1}
                onClick={() => choose(String(idx + 1))}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <div className="mailRow">
            {check(inv ? 'Include this invoice' : 'Include this table', table.include, (v) =>
              change({ include: v }),
            )}
            {!inv && (
              <span className="mailNote">
                {table.rows.length} × {table.rows[0].length}
              </span>
            )}
          </div>
          {issues[idx] > 0 && (
            <div className="mailWarning">
              {tr(
                inv
                  ? 'Check missing fields and compare subtotal plus tax with the total.'
                  : 'Check dates, descriptions and amounts. Lines without a recognized date may be omitted.',
              )}
            </div>
          )}
          {inv ? (
            <div className="financeFields">
              {invoiceFields.map((k, j) => (
                <label key={k}>
                  {tr(k)}
                  <input
                    type="text"
                    maxLength={32767}
                    value={table.rows[1][j]}
                    onChange={(e) => {
                      const row = table.rows[1].slice()
                      row[j] = e.target.value
                      change({ rows: [table.rows[0], row] })
                    }}
                  />
                </label>
              ))}
            </div>
          ) : (
            <>
              <div className="extractTable" key={idx}>
                <table>
                  <tbody>
                    {table.rows.slice(start, start + perPage).map((row, r) => {
                      const n = r + start
                      const excluded = table.skip.includes(n)
                      return (
                        <tr
                          key={n}
                          className={
                            excluded ? 'mutedRow' : opts.header && n === first ? 'headerRow' : ''
                          }
                        >
                          <th>
                            <label>
                              <input
                                type="checkbox"
                                aria-label={tr('Row') + ' ' + (n + 1)}
                                disabled={finance && n === 0}
                                checked={!excluded}
                                onChange={() =>
                                  change({
                                    skip: excluded
                                      ? table.skip.filter((i) => i !== n)
                                      : [...table.skip, n],
                                  })
                                }
                              />
                              {n + 1}
                            </label>
                          </th>
                          {row.map((value, j) => (
                            <td key={j}>
                              {finance && n === 0 ? (
                                <span>{tr(value)}</span>
                              ) : (
                                <input
                                  aria-label={tr('Row') + ' ' + (n + 1) + ' · ' + (j + 1)}
                                  disabled={excluded}
                                  maxLength={32767}
                                  style={{
                                    width:
                                      Math.max(
                                        9,
                                        Math.min(
                                          34,
                                          Math.max(
                                            ...table.rows.slice(0, 65).map((t) => t[j].length),
                                          ) + 3,
                                        ),
                                      ) + 'ch',
                                  }}
                                  value={value}
                                  onChange={(e) => {
                                    const rows = table.rows.slice()
                                    rows[n] = row.slice()
                                    rows[n][j] = e.target.value
                                    change({ rows })
                                  }}
                                />
                              )}
                            </td>
                          ))}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mailRow">
                <span className="mailNote">{tr('Edit cells or uncheck rows to omit them.')}</span>
                {table.rows.length > perPage && (
                  <div className="mailNav">
                    <button
                      aria-label={tr('Previous page')}
                      disabled={!start}
                      onClick={() => scroll(start - perPage)}
                    >
                      <ChevronLeft size={17} />
                    </button>
                    {start + 1}–{Math.min(start + perPage, table.rows.length)} / {table.rows.length}
                    <button
                      aria-label={tr('Next page')}
                      disabled={start + perPage >= table.rows.length}
                      onClick={() => scroll(start + perPage)}
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          <div className="extractOptions">
            {!finance &&
              check('First row contains headers', opts.header, (header) => update({ header }))}
            {!finance &&
              opts.header &&
              check('Combine tables with matching headers', opts.combine, (combine) =>
                update({ combine }),
              )}
            {check('Add source file and page', opts.trace, (trace) => update({ trace }))}
            {option(
              'Number format',
              { Text: 'Keep as text', '1,234.56': '1,234.56', '1.234,56': '1.234,56' },
              opts.numbers,
              (v) => update({ numbers: v as Options['numbers'] }),
            )}
          </div>
          {error || result.error ? (
            <div ref={toolAlert} role="alert" className="redError">
              {error || result.error}
            </div>
          ) : null}
          <div className="mailCounts">
            <b>
              {tr('Sheets')} · {groups?.length ?? 0}
            </b>
            <span>
              {tr('Data rows')} · {downloads}
            </span>
          </div>
          <button className="btn" onClick={() => download()} disabled={!groups || busy}>
            <Download />
            {tr(busy ? 'Preparing download…' : 'Download Excel')}
          </button>
          {finance && (
            <button
              className="btn secondary"
              disabled={!groups || busy}
              onClick={() => download(true)}
            >
              {tr('Download CSV')}
            </button>
          )}
        </div>
        <section className="mailOutput">
          <div className="mailRow">
            <strong>
              {tr('Source page')} · {table.page + 1}
              {table.ocr ? ' · OCR' : ''}
            </strong>
            <div className="mailNav">
              <button aria-label={tr(zoom ? 'Zoom out' : 'Zoom in')} onClick={() => enlarge(!zoom)}>
                {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
              </button>
            </div>
          </div>
          <div className={'stampPaper' + (zoom ? ' stampZoom' : '')} key={idx}>
            {src === 'failed' ? (
              tr('Preview unavailable. Try a different PDF.')
            ) : src ? (
              <img src={src} alt={tr('Source page')} />
            ) : (
              <span role="status">{tr('Preparing preview…')}</span>
            )}
          </div>
          <span className="mailNote">{file.name}</span>
        </section>
      </fieldset>
    </div>
  )
}
