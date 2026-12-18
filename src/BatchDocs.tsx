import { toolAlert } from './usage'
import { useResultAccess, sourceFiles } from './ResultAccess'
import { useState, useEffect, useRef, useMemo } from 'react'
import { Download, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, X, FileText } from 'lucide-react'
import { SheetStart, type EditorProps } from './SheetStart'
import { tr, errorText, locale } from './i18n'
import { Dropdown } from './Dropdown'
import {
  billingSample,
  formSample,
  defaults,
  currencies,
  columns,
  billingMap,
  match,
  bills,
  formRows,
  outputName,
} from './documentRows'
import type { Template } from './documentPdf'

export function BatchDocs({ forms, onActive }: { forms: boolean; onActive: (v: boolean) => void }) {
  const sample = forms ? formSample : billingSample
  return (
    <SheetStart
      onActive={onActive}
      Editor={forms ? FormEditor : BillEditor}
      sample={sample}
      filename={forms ? 'form-data.csv' : 'items.csv'}
      prompt={forms ? 'Start with your spreadsheet' : 'Drop your line items here'}
      limit={forms ? 'Use up to 200 rows.' : 'Use up to 5,000 rows and 500 orders.'}
    >
      <div className="example mailExample">
        <h2>{tr(forms ? 'One filled PDF per row' : 'One PDF per document number')}</h2>
        <div className="mailTable">
          <table>
            <thead>
              <tr>
                {(forms ? sample.head : ['Document number', 'Item', 'Quantity']).map((v) => (
                  <th key={v}>{tr(v)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sample.rows.map((row, i) => (
                <tr key={i}>
                  {(forms ? row : [row[0], row[5], row[6]]).map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mailNote">
          {tr(
            forms
              ? 'Next, choose a fillable PDF and match its fields to your columns.'
              : 'Repeat the same number for each item on an invoice or quote.',
          )}
        </p>
      </div>
    </SheetStart>
  )
}
function FormEditor(props: EditorProps) {
  return <Editor {...props} forms />
}
function BillEditor(props: EditorProps) {
  return <Editor {...props} forms={false} />
}
const message = (e: unknown) =>
  errorText(e instanceof Error ? e.message : 'Download failed. Try again.')
export function selectBox(
  label: string,
  options: string[],
  index: number,
  choose: (i: number) => void,
) {
  return (
    <label>
      {label}
      <Dropdown
        label={label}
        options={options.map((label, i) => ({ label, value: String(i) }))}
        value={String(index)}
        onChange={(v) => choose(+v)}
      />
    </label>
  )
}
export function Pages({
  page,
  total,
  go,
}: {
  page: number
  total: number
  go: (p: number) => void
}) {
  return (
    <div className="mailNav">
      <button aria-label={tr('Previous page')} disabled={page <= 0} onClick={() => go(page - 1)}>
        <ChevronLeft size={16} />
      </button>
      {page + 1} / {total}
      <button
        aria-label={tr('Next page')}
        disabled={page + 1 >= total}
        onClick={() => go(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  )
}
function Editor({ source, forms, close }: EditorProps & { forms: boolean }) {
  const [sheetNo, switchSheet] = useState(0)
  const sheet = source.sheets[sheetNo]
  const [template, setTemplate] = useState<Template>()
  const [filename, name] = useState('')
  const [map, setMap] = useState(() => (forms ? [] : billingMap(sheet.head)))
  const [flat, flatten] = useState(true)
  const [opts, configure] = useState({
    ...defaults,
    seller: source.file ? '' : 'Studio North\n18 Maple Lane, Portland',
    comma: !!source.file && ['de', 'es', 'fr'].includes(locale),
  })
  const [index, select] = useState(0),
    [page, go] = useState(0),
    [pages, setPages] = useState(0)
  const [zoom, enlarge] = useState(false)
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [src, preview] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)
  const stop = () => task.current?.abort()
  useEffect(() => stop, [])
  function mapping(head: string[], t?: Template) {
    return forms ? match(head, t?.fields.map((f) => f.name) ?? []) : billingMap(head)
  }
  async function load(file?: File) {
    wait(tr('Opening file…'))
    fail('')
    setTemplate(undefined)
    name('')
    try {
      if (file && file.size > 10 * 1024 ** 2) throw Error('Use a PDF up to 10 MB.')
      const { sampleForm, inspect } = await import('./documentPdf')
      const t = await inspect(file ? new Uint8Array(await file.arrayBuffer()) : await sampleForm())
      setTemplate(t)
      name(file?.name ?? tr('Free sample'))
      setMap(mapping(sheet.head, t))
      select(0)
    } catch (e) {
      fail(message(e))
    } finally {
      wait('')
    }
  }
  useEffect(() => {
    if (forms && !source.file) void load()
  }, [])
  const result = useMemo(() => {
    try {
      if (forms) {
        if (!template) return {}
        const rows = formRows(sheet, template.fields, map)
        if (
          rows.length * template.pages > 1000 ||
          rows.length * template.data.length > 120 * 1024 * 1024
        )
          throw Error('Output too large. Split the batch.')
        return {
          labels: rows.map((_, i) => tr('Row') + ' ' + (i + 1)),
          make: async (i: number) => {
            const { filled } = await import('./documentPdf')
            return { name: outputName('form', i), bytes: await filled(template, rows[i], flat) }
          },
        }
      }
      const docs = bills(sheet, map, opts)
      const prefix = opts.kind.toLowerCase()
      return {
        labels: docs.map((d) => d.id + ' · ' + d.customer),
        make: async (i: number) => {
          const { billPdf, fontMeasure } = await import('./documentPdf')
          return {
            name: outputName(prefix, i, docs[i].id),
            bytes: await billPdf(docs[i], opts, tr, await fontMeasure()),
          }
        },
      }
    } catch (e) {
      return { error: message(e) }
    }
  }, [sheet, map, opts, template, flat, forms])
  const count = result.labels?.length || 0
  const current = index < count ? index : 0
  useEffect(() => {
    go(0)
    setPages(0)
  }, [current, result])
  useEffect(() => {
    const c = new AbortController()
    preview('')
    if (!result.make) return
    fail('')
    const make = result.make
    const timer = setTimeout(async () => {
      try {
        const { renderPage } = await import('./stampPreview')
        const { bytes } = await make(current)
        c.signal.throwIfAborted()
        const url = await renderPage(bytes, page, c.signal, (n) => {
          if (!c.signal.aborted) setPages(n)
        })
        if (!c.signal.aborted) preview(url)
      } catch (e) {
        if (!c.signal.aborted) fail(message(e))
      }
    }, 160)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [result, current, page])
  const origin = useMemo(
    () =>
      source.file
        ? sourceFiles(template ? [source.file, new Blob([template.data.slice()])] : [source.file])
        : undefined,
    [source.file, template],
  )
  const ready = !!src && !!result.make && (forms || !!opts.seller.trim())
  const access = useResultAccess(ready ? origin : undefined, !source.file)
  async function download() {
    if (!result.make || busy || !src) return
    const c = (task.current = new AbortController())
    wait(tr('Preparing download…'))
    fail('')
    let n = 0
    try {
      const { deliver } = await import('./documentExport')
      await deliver(
        forms ? 'forms' : opts.kind.toLowerCase() + 's',
        count,
        result.make,
        !source.file,
        (i) => {
          n = i
          wait(tr('Preparing download…') + ' ' + i + ' / ' + count)
        },
        c.signal,
        access.identity,
      )
    } catch (e) {
      if (!c.signal.aborted) fail((n ? result.labels![n - 1] + ' · ' : '') + message(e))
    } finally {
      task.current = null
      wait('')
    }
  }
  function field(i: number) {
    const f = template?.fields[i]
    const title = f
      ? f.name + (f.required ? ' *' : '')
      : tr(i === 4 && opts.kind === 'Quote' ? 'Valid until' : columns[i]) +
        ([0, 1, 5, 6, 7].includes(i) ? ' *' : '')
    return (
      <div key={i}>
        {selectBox(title, [tr('Not used'), ...sheet.head], map[i] + 1, (n) => {
          const next = [...map]
          next[i] = n - 1
          setMap(next)
        })}
        {f?.options && <small>{f.options.join(' · ')}</small>}
        {f?.type === 'check' && <small>Yes / No · 1 / 0</small>}
      </div>
    )
  }
  return (
    <div className="mailEditor packing batchDocs">
      <div className="mailRow">
        <strong>
          {source.file?.name ?? tr('Free sample')} · {sheet.rows.length} {tr('Rows')}
        </strong>
        <button className="link" disabled={!!busy} onClick={close}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      {busy && (
        <div role="status" className="mailRow">
          {busy}
          {task.current && (
            <button className="link" onClick={stop}>
              {tr('Cancel')}
            </button>
          )}
        </div>
      )}
      <fieldset className="mailGrid" disabled={!!busy}>
        <div className="mailSettings">
          {source.sheets.length > 1 &&
            selectBox(
              tr('Worksheet'),
              source.sheets.map((s) => s.sheet),
              sheetNo,
              (i) => {
                switchSheet(i)
                setMap(mapping(source.sheets[i].head, template))
                select(0)
              },
            )}
          {forms ? (
            <>
              {source.file && (
                <>
                  <input
                    type="file"
                    hidden
                    accept=".pdf,application/pdf"
                    ref={input}
                    onChange={(e) => {
                      if (e.target.files?.[0]) void load(e.target.files[0])
                      e.target.value = ''
                    }}
                  />
                  <button className="btn" onClick={() => input.current?.click()}>
                    <FileText />
                    {tr('Choose fillable PDF')}
                  </button>
                  <span className="mailNote">
                    {filename ||
                      tr('Use an unsigned AcroForm with text, checkbox or choice fields.')}
                  </span>
                </>
              )}
              {template && (
                <>
                  <strong>{tr('Match fields')}</strong>
                  <div className="mailPair">{template.fields.map((_, i) => field(i))}</div>
                  <p className="mailNote">
                    {tr('Unmapped fields are cleared. Check that every value fits.')}
                  </p>
                  <label className="option">
                    <input
                      type="checkbox"
                      checked={flat}
                      onChange={(e) => flatten(e.target.checked)}
                    />
                    {tr('Flatten filled fields')}
                  </label>
                </>
              )}
            </>
          ) : (
            <>
              <div className="mailPair">
                {selectBox(
                  tr('Document type'),
                  [tr('Invoice'), tr('Quote')],
                  opts.kind === 'Invoice' ? 0 : 1,
                  (i) => configure({ ...opts, kind: i ? 'Quote' : 'Invoice' }),
                )}
                {selectBox(tr('Currency'), currencies, currencies.indexOf(opts.currency), (i) =>
                  configure({ ...opts, currency: currencies[i] }),
                )}
              </div>
              <label>
                {tr('Seller name and contact')} *
                <textarea
                  rows={3}
                  maxLength={250}
                  value={opts.seller}
                  onChange={(e) => configure({ ...opts, seller: e.target.value })}
                />
              </label>
              <label>
                {tr('Terms or payment details')}
                <textarea
                  rows={2}
                  maxLength={300}
                  value={opts.note}
                  onChange={(e) => configure({ ...opts, note: e.target.value })}
                />
              </label>
              {selectBox(tr('Number format'), ['1234.56', '1234,56'], +opts.comma, (i) =>
                configure({ ...opts, comma: !!i }),
              )}
              <details open={!!result.error || undefined}>
                <summary>{tr('Match fields')} ▾</summary>
                <div className="mailPair">{columns.map((_, i) => field(i))}</div>
              </details>
              <span className="mailNote">{tr('Tax is added to each line. Enter 5 for 5%.')}</span>
            </>
          )}
        </div>
        <section className="mailOutput mailSettings">
          {access.gate(
            <p>
              {tr('Limited preview')} · {count} {tr('Documents')}
            </p>,
          )}
          {access.full &&
            count > 0 &&
            selectBox(tr(forms ? 'Row' : 'Documents'), result.labels!, current, select)}
          {result.make && access.full && (forms || !!opts.seller.trim()) && (
            <>
              <div className="mailRow">
                <strong>{tr('Pages')}</strong>
                <div className="mailNav">
                  {pages > 0 && <Pages page={page} total={pages} go={go} />}
                  <button
                    aria-label={tr(zoom ? 'Zoom out' : 'Zoom in')}
                    onClick={() => enlarge(!zoom)}
                  >
                    {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
                  </button>
                </div>
              </div>
              <div className={'stampPaper' + (zoom ? ' stampZoom' : '')}>
                {src ? (
                  <img src={src} alt={tr('Preview')} />
                ) : (
                  !error && <span>{tr('Preparing preview…')}</span>
                )}
              </div>
            </>
          )}
          {(error || result.error) && (
            <div className="redError" ref={toolAlert} role="alert">
              {error || result.error}
            </div>
          )}
          {forms && !template && !error && (
            <div className="mailNote">
              {tr('Next, choose a fillable PDF and match its fields to your columns.')}
            </div>
          )}
          {!forms && !opts.seller.trim() && (
            <div className="mailWarning">{tr('Enter seller details before downloading.')}</div>
          )}
          {access.full && count > 0 && (
            <button
              className="btn"
              disabled={!src || !!busy || (!forms && !opts.seller.trim())}
              onClick={download}
            >
              <Download />
              {tr(count === 1 ? 'Download PDF' : 'Download ZIP')} · {count} PDF
            </button>
          )}
        </section>
      </fieldset>
    </div>
  )
}
