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
import './pdfTables.css'

type Batch = Awaited<ReturnType<typeof readTables>> & { files: File[]; sample: boolean }
const languages = {
  eng: 'English',
  deu: 'Deutsch',
  fra: 'Français',
  spa: 'Español',
  jpn: '日本語',
  chi_sim: '简体中文',
}
const code = { en: 'eng', de: 'deu', es: 'spa', fr: 'fra', ja: 'jpn' }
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
function example() {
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
export function PdfTables({ onActive }: { onActive: (b: boolean) => void }) {
  const [batch, show] = useState<Batch>()
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [ocr, toggle] = useState(false)
  const [lang, choose] = useState<string>(code[locale])
  const [gap, adjust] = useState('0.85')
  const [drag, hover] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  async function load(files?: File[]) {
    if (busy || files?.length === 0) return
    const control = new AbortController()
    task.current = control
    const signal = control.signal
    let index = 0
    wait(tr('Opening files…'))
    fail('')
    try {
      const sources = files ?? (await (await import('./pdfTableSample')).examples())
      const { readTables } = await import('./pdfTableReader')
      signal.throwIfAborted()
      const result = await Promise.race([
        readTables(sources, ocr ? lang : '', +gap, signal, (i, n, t, scan) => {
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
        }),
        new Promise<never>((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('Cancel')), { once: true }),
        ),
      ])
      if (!result.grids.length) {
        fail(tr('No aligned tables found. Try closer columns or enable OCR for scans.'))
        return
      }
      show({ ...result, files: sources, sample: !files })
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
  if (batch)
    return (
      <Review
        batch={batch}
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
              {option(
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
          <div role="alert" className="redError">
            {error}
          </div>
        )}
      </div>
      {example()}
    </div>
  )
}
const perPage = 20
function Review({ batch, close }: { batch: Batch; close: () => void }) {
  const [tables, set] = useState(batch.grids)
  const [idx, select] = useState(0)
  const [start, scroll] = useState(0)
  const [opts, configure] = useState<Options>(initial)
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
        ),
      }
    } catch (e) {
      return { error: tr(e instanceof Error ? e.message : 'Could not process the PDF.') }
    }
  }, [tables, opts, batch])
  const groups = result.groups
  const downloads = groups?.reduce((n, g) => n + g.rows.length, 0) ?? 0
  async function download() {
    if (!groups || busy) return
    wait(true)
    fail('')
    try {
      const w = (writer.current = new Worker(new URL('./pdfTableBook.worker.ts', import.meta.url), {
        type: 'module',
      }))
      const bytes = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
        w.onerror = () => reject(Error())
        w.onmessage = (e) => (e.data ? resolve(e.data) : reject(Error()))
        w.postMessage(groups)
      })
      await save(
        'pdf-tables.xlsx',
        bytes,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        { sample: batch.sample },
      )
    } catch {
      fail(tr('Download failed. Try again.'))
    } finally {
      writer.current?.terminate()
      writer.current = null
      wait(false)
    }
  }
  const first = table.rows.findIndex((_, i) => !table.skip.includes(i))
  return (
    <div className="mailEditor excelPdf">
      <div className="mailRow">
        <strong>
          {batch.sample ? tr('Free sample') : tr('PDF files')} · {batch.files.length}　{tr('Pages')}{' '}
          · {batch.total}　{tr('Tables')} · {tables.length}
        </strong>
        <button className="link" disabled={busy} onClick={close}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      {batch.skipped.length > 0 && (
        <details className="mailWarning">
          <summary>
            {tr('Pages without a table')} · {batch.skipped.length}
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
      <fieldset disabled={busy} className="mailGrid">
        <div className="mailSettings">
          <div className="extractChoice">
            {option(
              'Table',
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
            {check('Include this table', table.include, (v) => change({ include: v }))}
            <span className="mailNote">
              {table.rows.length} × {table.rows[0].length}
            </span>
          </div>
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
                                    Math.max(...table.rows.slice(0, 65).map((t) => t[j].length)) +
                                      3,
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
          <div className="extractOptions">
            {check('First row contains headers', opts.header, (header) => update({ header }))}
            {opts.header &&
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
            <div role="alert" className="redError">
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
          <button className="btn" onClick={download} disabled={!groups || busy}>
            <Download />
            {tr(busy ? 'Preparing download…' : 'Download Excel')}
          </button>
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
