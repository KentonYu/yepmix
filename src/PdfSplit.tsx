import { toolAlert } from './usage'
import { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Files,
  Download,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
  FileText,
  ArrowRight,
} from 'lucide-react'
import { tr } from './i18n'
import { Dropdown } from './Dropdown'
import { save } from './download'
import { processInWorker } from './stampClient'
import { limits } from './stamp'
import {
  makePlan,
  initial,
  divisions,
  references,
  key,
  type Options,
  type Source,
} from './pdfParts'

const message = (e: unknown) => tr(e instanceof Error ? e.message : 'Could not process the PDF.')
function Example() {
  return (
    <div className="example mailExample">
      <h2>{tr('One PDF, three invoices')}</h2>
      <div className="cutDemo">
        <div>
          <Files size={26} />
          <strong>Invoices.pdf</strong>
          <small>{tr('Pages')} · 4</small>
        </div>
        <ArrowRight size={18} />
        <section>
          {['1–2', '3', '4'].map((pages, i) => (
            <div key={i}>
              <FileText size={16} />
              <span>INV-{1041 + i}.pdf</span>
              <small>{pages}</small>
            </div>
          ))}
        </section>
      </div>
      <p className="mailNote">
        {tr('Review page breaks and file names before downloading the ZIP.')}
      </p>
    </div>
  )
}

export function PdfSplit({ onActive }: { onActive: (v: boolean) => void }) {
  const [sources, list] = useState<Source[]>([])
  const [sample, demo] = useState(false)
  const [drag, hover] = useState(false)
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [opts, set] = useState<Options>(initial)
  const [cuts, mark] = useState<Record<string, boolean>>({})
  const [edits, rename] = useState<Record<string, string>>({})
  const [[source, page], jump] = useState([0, 0])
  const [preview, show] = useState('')
  const [zoom, enlarge] = useState(false)
  const [review, filter] = useState(false)
  const task = useRef<AbortController | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const total = sources.reduce((n, s) => n + s.pages, 0)
  const item = sources[source]
  const result = useMemo(() => {
    if (!sources.length) return {}
    try {
      return { parts: makePlan(sources, opts, cuts, edits) }
    } catch (e) {
      return { error: message(e) }
    }
  }, [sources, opts, cuts, edits])
  const parts = result.parts ?? []
  const part = parts.find((p) => p.source === source && page >= p.from && page <= p.to)
  const missing = parts.filter((p) => p.missing)
  const row = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = row.current
    if (!el) return
    const parent = el.parentElement!
    if (
      el.offsetTop < parent.scrollTop ||
      el.offsetTop + el.offsetHeight > parent.scrollTop + parent.clientHeight
    )
      parent.scrollTop = el.offsetTop
  }, [part?.id, review])
  useEffect(() => () => task.current?.abort(), [])
  useLayoutEffect(() => {
    show('')
    if (!item) return
    const control = new AbortController()
    async function draw() {
      const { renderPage } = await import('./stampPreview')
      const data = new Uint8Array(await item.file.arrayBuffer())
      control.signal.throwIfAborted()
      const img = await renderPage(data, page, control.signal)
      if (!control.signal.aborted) show(img)
    }
    draw().catch(() => {
      if (!control.signal.aborted) show('failed')
    })
    return () => control.abort()
  }, [item, page])

  function change(values: Partial<Options>) {
    set({ ...opts, ...values })
    filter(false)
    fail('')
    if ('division' in values || 'interval' in values) mark({})
  }
  function removeSource() {
    function shift<T>(values: Record<string, T>) {
      const next: Record<string, T> = {}
      for (const [id, value] of Object.entries(values)) {
        const [i, n] = id.split('-').map(Number)
        if (i !== source) next[key(i > source ? i - 1 : i, n)] = value
      }
      return next
    }
    mark(shift(cuts))
    rename(shift(edits))
    list(sources.filter((_, i) => i !== source))
    jump([Math.min(source, sources.length - 2), 0])
    filter(false)
    fail('')
  }
  function reset() {
    list([])
    demo(false)
    set(initial)
    rename({})
    mark({})
    fail('')
    filter(false)
    jump([0, 0])
    enlarge(false)
    onActive(false)
  }
  async function load(files?: File[]) {
    if (busy || files?.length === 0) return
    const control = new AbortController()
    task.current = control
    let index = 0
    fail('')
    wait(tr('Opening files…'))
    try {
      const prior = sample || !files ? [] : sources
      if (files) limits([...prior.map((e) => e.file), ...files])
      const response = await processInWorker(
        files ? { action: 'inspect', files } : { action: 'split-sample' },
        control.signal,
        (i) => {
          index = i
          wait(tr('Opening files…') + ' ' + (i + 1))
        },
      )
      if (!('entries' in response)) return
      if (
        response.entries.reduce(
          (n, e) => n + e.pages,
          prior.reduce((n, s) => n + s.pages, 0),
        ) > 1000
      )
        throw Error('Use up to 1,000 pages in total.')
      const { extractLines } = await import('./stampPreview')
      const next = prior.slice()
      for (const [i, entry] of response.entries.entries()) {
        index = i
        const text = await extractLines(entry.file, entry.pages, control.signal, (n) =>
          wait(
            tr('Reading pages…') +
              ' ' +
              (i + 1) +
              ' / ' +
              response.entries.length +
              ' · ' +
              n +
              ' / ' +
              entry.pages,
          ),
        )
        next.push({ ...entry, text })
      }
      if (!prior.length) {
        set(initial)
        rename({})
        mark({})
      }
      list(next)
      demo(!files)
      jump([prior.length, 0])
      filter(false)
      onActive(true)
    } catch (e) {
      if (!control.signal.aborted)
        fail((files?.[index] ? files[index].name + ' · ' : '') + message(e))
    } finally {
      wait('')
      task.current = null
    }
  }
  async function download() {
    if (!parts.length || busy) return
    const control = new AbortController()
    task.current = control
    const files = sources.map((s) => s.file)
    let index = 0
    fail('')
    wait(tr('Preparing download…'))
    try {
      const outputs = parts.map(({ source, from, to, name }) => ({ source, from, to, name }))
      const response = await processInWorker(
        { action: 'partition', files, parts: outputs },
        control.signal,
        (i) => {
          index = i
          wait(tr('Preparing download…') + ' ' + (i + 1) + ' / ' + files.length)
        },
      )
      control.signal.throwIfAborted()
      if ('bytes' in response)
        await save(response.name, response.bytes, 'application/zip', {
          sample,
          file: new Blob(files),
          sep: JSON.stringify([files.map((f) => [f.name, f.size]), outputs]),
        })
    } catch (e) {
      if (!control.signal.aborted) fail(files[index].name + ' · ' + message(e))
    } finally {
      wait('')
      task.current = null
    }
  }
  const input = (
    <input
      type="file"
      multiple
      hidden
      ref={picker}
      disabled={!!busy}
      accept=".pdf,application/pdf"
      onChange={(e) => {
        void load(Array.from(e.target.files ?? []))
        e.target.value = ''
      }}
    />
  )
  const status = (
    <>
      {busy && (
        <div className="mailRow" role="status">
          {busy}
          <button className="link" onClick={() => task.current?.abort()}>
            {tr('Cancel')}
          </button>
        </div>
      )}
      {error && (
        <p className="redError" ref={toolAlert} role="alert">
          {error}
        </p>
      )}
    </>
  )
  const drop = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault()
      hover(true)
    },
    onDragLeave: () => hover(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      hover(false)
      void load(Array.from(e.dataTransfer.files))
    },
  }
  if (!item)
    return (
      <div className="task stamp">
        <div className="panel">
          {input}
          <div
            className={'drop' + (drag ? ' dragging' : '')}
            {...drop}
            onClick={() => picker.current?.click()}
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
            <div className="limits">{tr('50 PDFs · 100 MB · 1,000 pages total')}</div>
          </div>
          <div className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </div>
          {status}
        </div>
        <Example />
      </div>
    )
  function choose(k: 'division' | 'reference', title: string, values: readonly string[]) {
    return (
      <label>
        {tr(title)}
        <Dropdown
          label={tr(title)}
          options={values.map((value) => ({ value, label: tr(value) }))}
          value={opts[k]}
          onChange={(v) => change({ [k]: v })}
        />
      </label>
    )
  }
  const now = sources.slice(0, source).reduce((n, s) => n + s.pages, 0) + page + 1
  const showMissing = review && missing.length > 0
  return (
    <div className="mailEditor stamp cut">
      {input}
      <div className="mailRow">
        <strong>
          {sample ? tr('Free sample') : tr('PDF files')} · {sources.length}　{tr('Pages')} · {total}
        </strong>
        <button className="link" disabled={!!busy} onClick={reset}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      <fieldset className="mailGrid" disabled={!!busy}>
        <div className="mailSettings">
          <div className="mailPair">
            {choose('division', 'Split method', divisions)}
            {choose('reference', 'Name files by', references)}
          </div>
          {opts.division === 'Every N pages' && (
            <label>
              {tr('Pages per file')}
              <input
                inputMode="numeric"
                maxLength={4}
                value={opts.interval}
                onChange={(e) => change({ interval: e.target.value })}
              />
            </label>
          )}
          {opts.reference === 'Text after label' && (
            <label>
              {tr('Label in PDF')}
              <input
                placeholder="Ref #"
                maxLength={64}
                value={opts.label}
                onChange={(e) => change({ label: e.target.value })}
              />
            </label>
          )}
          {opts.division === 'By reference' && (
            <div className="mailNote">
              {tr(
                'Only adjacent pages with the same reference stay together. Unmatched pages start separate files.',
              )}
            </div>
          )}
          <label>
            {tr('Prefix')}
            <input
              maxLength={28}
              value={opts.prefix}
              placeholder="2026-"
              onChange={(e) => change({ prefix: e.target.value })}
            />
          </label>
          {result.error && (
            <div ref={toolAlert} role="alert" className="redError">
              {result.error}
            </div>
          )}
          <div className="mailRow">
            <strong>
              {tr('Output files')} · {parts.length}
            </strong>
            <button className="link" onClick={() => picker.current?.click()}>
              + {tr(sample ? 'Use my PDFs' : 'Add PDFs')}
            </button>
          </div>
          {!!missing.length && (
            <div className="mailWarning">
              <div className="mailRow">
                {tr('Names to review')} · {missing.length}
                <button
                  className="link"
                  aria-pressed={showMissing}
                  onClick={() => {
                    if (!showMissing) jump([missing[0].source, missing[0].from])
                    filter(!showMissing)
                  }}
                >
                  {tr(showMissing ? 'Show all' : 'Review')}
                </button>
              </div>
              {tr('No match. The original name is used unless you edit it.')}
            </div>
          )}
          {parts.length > 0 && (
            <div className={'stampFiles cutList' + (drag ? ' dragging' : '')} {...drop}>
              {(showMissing ? missing : parts).map((p) => (
                <button
                  key={p.id}
                  ref={part === p ? row : null}
                  aria-pressed={part === p}
                  onClick={() => jump([p.source, p.from])}
                >
                  <FileText size={17} />
                  <span>
                    <b>{p.name}</b>
                    <small>
                      {sources[p.source].file.name} · {tr('Pages')} {p.from + 1}
                      {p.to > p.from ? '–' + (p.to + 1) : ''}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="mailNote">
            {tr(
              'Scans need manual names. Check each file before sharing. Split copies omit links and bookmarks.',
            )}
          </div>
        </div>
        <section className="mailOutput">
          <div className="mailRow">
            <strong>{tr('Print preview')}</strong>
            <div className="mailNav">
              <button aria-label={tr(zoom ? 'Zoom out' : 'Zoom in')} onClick={() => enlarge(!zoom)}>
                {zoom ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
              </button>
              <button
                aria-label={tr('Previous page')}
                disabled={now === 1}
                onClick={() =>
                  jump(page ? [source, page - 1] : [source - 1, sources[source - 1].pages - 1])
                }
              >
                <ChevronLeft size={17} />
              </button>
              {now} / {total}
              <button
                aria-label={tr('Next page')}
                disabled={now === total}
                onClick={() => jump(page + 1 < item.pages ? [source, page + 1] : [source + 1, 0])}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <div key={now} className={'stampPaper' + (zoom ? ' stampZoom' : '')}>
            {preview === 'failed' ? (
              <div className="redError">{tr('Preview unavailable. Try a different PDF.')}</div>
            ) : preview ? (
              <img src={preview} alt={tr('Print preview')} />
            ) : (
              <span role="status">{tr('Preparing preview…')}</span>
            )}
          </div>
          <div className="mailRow">
            <span className="mailNote">
              {item.file.name} · {page + 1} / {item.pages}
            </span>
            {sources.length > 1 && (
              <button
                className="link"
                aria-label={tr('Remove') + ' ' + item.file.name}
                onClick={removeSource}
              >
                <X size={15} />
                {tr('Remove')}
              </button>
            )}
          </div>
          {part && (
            <div className="mailSettings">
              {opts.division !== 'Rename only' && (
                <label className="option">
                  <input
                    type="checkbox"
                    disabled={!page}
                    checked={part.from === page}
                    onChange={(e) => {
                      mark({ ...cuts, [key(source, page)]: e.target.checked })
                      filter(false)
                      fail('')
                    }}
                  />
                  {tr('Start a file on this page')}
                </label>
              )}
              <label>
                {tr('Output name')}
                <input
                  key={part.id}
                  maxLength={100}
                  value={edits[part.id] ?? part.name.slice(0, -4)}
                  onChange={(e) => {
                    rename({ ...edits, [part.id]: e.target.value })
                    fail('')
                  }}
                />
              </label>
            </div>
          )}
          <button disabled={!parts.length || !!busy} className="btn" onClick={download}>
            <Download />
            {tr('Download ZIP')}
          </button>
          <div className="mailNote">{tr('One ZIP with a CSV index counts as one batch.')}</div>
        </section>
      </fieldset>
      {status}
    </div>
  )
}
