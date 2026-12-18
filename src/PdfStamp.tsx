import { toolAlert } from './usage'
import { useRef, useState, useLayoutEffect, useMemo, useEffect } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  Files,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Dropdown } from './Dropdown'
import { tr } from './i18n'
import { defaults, plan, limits, positions, modes, type Settings, type Entry } from './stamp'
import { processInWorker, watermark } from './stampClient'
import { save } from './download'

function message(e: unknown) {
  return tr(e instanceof Error ? e.message : 'Could not process the PDF.')
}
export function PdfStamp({ onActive }: { onActive: (value: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController | null>(null)
  const [entries, list] = useState<Entry[]>([])
  const [sample, demo] = useState(false)
  const [o, set] = useState<Settings>(defaults)
  const [drag, hover] = useState(false)
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [current, pick] = useState(0)
  const [page, go] = useState(0)
  const [zoom, enlarge] = useState(false)
  const [src, view] = useState('')
  const [problem, warn] = useState('')
  const count = entries.reduce((n, e) => n + e.pages, 0)
  const result = useMemo(() => {
    if (!entries.length) return {}
    try {
      return { jobs: plan(entries, o) }
    } catch (e) {
      return { error: message(e) }
    }
  }, [entries, o])
  const jobs = result.jobs
  const job = jobs?.[current]
  useEffect(() => () => pending.current?.abort(), [])
  useLayoutEffect(() => {
    view('')
    warn('')
    fail('')
    if (!job) return
    const control = new AbortController()
    const signal = control.signal
    const timer = setTimeout(async () => {
      try {
        const image = await watermark(o)
        const r = await processInWorker(
          { action: 'stamp', jobs: [job], page, opts: o, image },
          signal,
        )
        if (!('bytes' in r)) throw Error()
        const { renderPage } = await import('./stampPreview')
        signal.throwIfAborted()
        const preview = await renderPage(r.bytes, page, signal)
        if (!signal.aborted) view(preview)
      } catch (e) {
        if (!signal.aborted)
          warn(
            e instanceof Error && e.message === 'Number too wide for this page. Shorten the prefix.'
              ? message(e)
              : tr('Preview unavailable. Try a different PDF.'),
          )
      }
    }, 180)
    return () => {
      clearTimeout(timer)
      control.abort()
    }
  }, [job, o, page])
  function select(i: number) {
    pick(i)
    go(0)
  }
  function reset() {
    list([])
    select(0)
    fail('')
    demo(false)
    onActive(false)
    set(defaults)
    enlarge(false)
  }
  function move(i: number, delta: number) {
    const next = entries.slice()
    const [entry] = next.splice(i, 1)
    next.splice(i + delta, 0, entry)
    list(next)
    select(i + delta)
  }
  function remove(i: number) {
    if (entries.length === 1) return reset()
    list(entries.filter((_, n) => n !== i))
    select(Math.min(i, entries.length - 2))
  }
  async function load(files?: File[]) {
    if (busy || files?.length === 0) return
    const controller = new AbortController()
    pending.current = controller
    let index = 0
    fail('')
    wait(tr('Opening files…'))
    try {
      const existing = sample || !files ? [] : entries
      if (files) limits([...existing.map((e) => e.file), ...files])
      const r = await processInWorker(
        files ? { action: 'inspect', files } : { action: 'sample' },
        controller.signal,
        (i) => {
          index = i
          wait(tr('Opening files…') + ' ' + (i + 1))
        },
      )
      if (!('entries' in r)) return
      const next = [...existing, ...r.entries]
      plan(next, defaults)
      if (!files) set({ ...defaults, mark: tr('Draft') })
      if (sample && files) set(defaults)
      demo(!files)
      list(next)
      select(existing.length)
      onActive(true)
    } catch (e) {
      if (!controller.signal.aborted)
        fail((files?.[index] ? files[index].name + ' · ' : '') + message(e))
    } finally {
      wait('')
      pending.current = null
    }
  }
  async function download() {
    if (!jobs || busy || !src) return
    const controller = new AbortController()
    pending.current = controller
    let index = 0
    wait(tr('Preparing download…'))
    fail('')
    try {
      const image = await watermark(o)
      const r = await processInWorker(
        { action: 'stamp', jobs, opts: o, image },
        controller.signal,
        (i) => {
          index = i
          wait(tr('Preparing download…') + ' ' + (i + 1) + ' / ' + jobs.length)
        },
      )
      controller.signal.throwIfAborted()
      if ('bytes' in r)
        await save(r.name, r.bytes, jobs.length === 1 ? 'application/pdf' : 'application/zip', {
          sample,
          file: new Blob(entries.map((e) => e.file)),
          sep: JSON.stringify([entries.map((e) => [e.file.name, e.file.size]), o]),
        })
    } catch (e) {
      if (!controller.signal.aborted) fail(entries[index].file.name + ' · ' + message(e))
    } finally {
      pending.current = null
      wait('')
    }
  }
  const fileInput = (
    <input
      ref={input}
      type="file"
      multiple
      hidden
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
        <div role="status" className="mailRow">
          {busy}
          <button className="link" onClick={() => pending.current?.abort()}>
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
  if (!entries.length)
    return (
      <div className="task stamp">
        <div className="panel">
          {fileInput}
          <div
            className={'drop' + (drag ? ' dragging' : '')}
            {...drop}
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
            <div className="limits">{tr('50 PDFs · 100 MB · 1,000 pages total')}</div>
          </div>
          <div className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </div>
          {status}
        </div>
        <div className="example mailExample">
          <h2>{tr('One sequence across files')}</h2>
          <div className="stampExample" aria-hidden="true">
            {['1041', '1041', '1042'].map((id, i) => (
              <div key={i}>
                <b>#{id}</b>
                <i />
                <i />
                <i />
                <em>{tr('Draft')}</em>
                <strong>DOC-00000{i + 1}</strong>
              </div>
            ))}
          </div>
          <p className="mailNote">
            {tr(
              'Keep each PDF separate. Get a ZIP with a CSV index of file names and page numbers.',
            )}
          </p>
        </div>
      </div>
    )
  function option(
    key: 'mode' | 'position' | 'angle' | 'digits' | 'color',
    title: string,
    values: readonly (string | number)[],
    labels?: string[],
  ) {
    return (
      <label>
        {tr(title)}
        <Dropdown
          label={tr(title)}
          value={String(o[key])}
          options={values.map((v, i) => ({
            value: String(v),
            label: tr(labels?.[i] ?? String(v)),
          }))}
          onChange={(v) => set({ ...o, [key]: typeof o[key] === 'number' ? Number(v) : v })}
        />
      </label>
    )
  }
  const idx = entries[current]
  const canNext = current < entries.length - 1 || page < idx.pages - 1
  return (
    <div className="stamp mailEditor">
      {fileInput}
      <div className="mailRow">
        <strong>
          {sample ? tr('Free sample') : tr('PDF files')} · {entries.length}　{tr('Pages')} · {count}
        </strong>
        <button className="link" disabled={!!busy} onClick={reset}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      <fieldset className="mailGrid" disabled={!!busy}>
        <div className="mailSettings">
          <div className={'stampFiles' + (drag ? ' dragging' : '')} {...drop}>
            {entries.map(({ file, pages }, i) => (
              <div className="stampFile" key={i}>
                <button aria-pressed={i === current} onClick={() => select(i)}>
                  <span>{file.name}</span>
                  <small>
                    {tr('Pages')} · {pages}{' '}
                    {jobs?.[i].first &&
                      ' · ' + jobs[i].first + (pages > 1 ? ' – ' + jobs[i].last : '')}
                  </small>
                </button>
                <button
                  title={tr('Move up')}
                  aria-label={tr('Move up') + ' ' + file.name}
                  disabled={!i}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  title={tr('Move down')}
                  aria-label={tr('Move down') + ' ' + file.name}
                  disabled={i === entries.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  title={tr('Remove')}
                  aria-label={tr('Remove') + ' ' + file.name}
                  onClick={() => remove(i)}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
          <button className="link" onClick={() => input.current?.click()}>
            + {tr(sample ? 'Use my PDFs' : 'Add PDFs')}
          </button>
          <div className="mailPair">
            {option('mode', 'Numbering', modes)}
            {o.mode !== 'No numbering' && option('position', 'Position', positions)}
          </div>
          {o.mode === 'Bates numbering' && (
            <>
              <div className="stampSequence">
                <label>
                  {tr('Prefix')}
                  <input
                    value={o.prefix}
                    maxLength={24}
                    onChange={(e) => set({ ...o, prefix: e.target.value })}
                  />
                </label>
                <label>
                  {tr('Start at')}
                  <input
                    inputMode="numeric"
                    maxLength={9}
                    value={o.start}
                    onChange={(e) => set({ ...o, start: e.target.value })}
                  />
                </label>
                {option('digits', 'Digits', [1, 2, 3, 4, 5, 6, 7, 8, 9])}
              </div>
              <label className="option">
                <input
                  type="checkbox"
                  checked={o.restart}
                  onChange={(e) => set({ ...o, restart: e.target.checked })}
                />
                {tr('Restart for each file')}
              </label>
            </>
          )}
          <label>
            {tr('Watermark text')}
            <input
              value={o.mark}
              placeholder={tr('Confidential')}
              onChange={(e) => set({ ...o, mark: e.target.value })}
              maxLength={80}
            />
          </label>
          {o.mark.trim() && (
            <>
              <div className="mailPair">
                {option(
                  'color',
                  'Color',
                  ['#a22c39', '#304b68', '#363b44', '#0e7557'],
                  ['Red', 'Blue', 'Gray', 'Green'],
                )}
                {option(
                  'angle',
                  'Rotation',
                  [0, 25, 35, 45, 60, 90],
                  ['0°', '25°', '35°', '45°', '60°', '90°'],
                )}
              </div>
              <div className="mailPair">
                {(['opacity', 'size'] as const).map((k) => (
                  <label key={k}>
                    {tr(k === 'opacity' ? 'Opacity' : 'Size')} · {o[k]}%
                    <input
                      type="range"
                      min={k === 'size' ? 20 : 5}
                      max={k === 'size' ? 95 : 100}
                      value={o[k]}
                      onChange={(e) => set({ ...o, [k]: +e.target.value })}
                    />
                  </label>
                ))}
              </div>
            </>
          )}
          <div className="mailNote">
            {tr('A watermark does not hide sensitive data. Check for overlaps before sharing.')}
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
                disabled={!current && !page}
                onClick={() => {
                  if (page) go(page - 1)
                  else {
                    pick(current - 1)
                    go(entries[current - 1].pages - 1)
                  }
                }}
              >
                <ChevronLeft size={17} />
              </button>
              {entries.slice(0, current).reduce((n, e) => n + e.pages, 0) + page + 1} / {count}
              <button
                aria-label={tr('Next page')}
                disabled={!canNext}
                onClick={() => (page + 1 < idx.pages ? go(page + 1) : select(current + 1))}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          <div className={'stampPaper' + (zoom ? ' stampZoom' : '')} key={current + '-' + page}>
            {result.error || problem ? (
              <div ref={toolAlert} role="alert" className="redError">
                {result.error || problem}
              </div>
            ) : src ? (
              <img src={src} alt={tr('Print preview')} />
            ) : (
              <span role="status">{tr('Preparing preview…')}</span>
            )}
          </div>
          <div className="mailNote">
            {idx.file.name} · {page + 1} / {idx.pages}
          </div>
          <button className="btn" onClick={download} disabled={!src || !job || !!busy}>
            <Download />
            {tr(entries.length === 1 ? 'Download PDF' : 'Download ZIP')}
          </button>
          {entries.length > 1 && (
            <div className="mailNote">{tr('One ZIP with a CSV index counts as one batch.')}</div>
          )}
        </section>
      </fieldset>
      {status}
    </div>
  )
}
