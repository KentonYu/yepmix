import { toolAlert } from './usage'
import { useState, useEffect, useRef } from 'react'
import { CloudUpload, Files, ShieldCheck, Download, X } from 'lucide-react'
import { AreaCanvas } from './PdfAreas'
import { selectBox, Pages } from './BatchDocs'
import { tr } from './i18n'
import { scopes, targets, type Mask } from './redactRules'

type Batch = { files: File[]; counts: number[]; sample: boolean }
export function RedactPdfs({ onActive }: { onActive: (b: boolean) => void }) {
  const [batch, set] = useState<Batch>()
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [drag, hover] = useState(false)
  const [index, pick] = useState(0)
  const [page, go] = useState(0)
  const [src, show] = useState('')
  const [scope, choose] = useState(0)
  const [masks, mark] = useState<Mask[]>([])
  const [reviewed, check] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  function update(next: Mask[]) {
    check(false)
    mark(next)
    fail('')
  }
  async function load(files?: File[]) {
    if (busy || files?.length === 0) return
    const c = (task.current = new AbortController())
    wait(tr('Opening files…'))
    fail('')
    try {
      const { pageCounts, examples } = await import('./redactPdf')
      const sources = files ?? (await examples())
      const counts = await pageCounts(sources, c.signal)
      c.signal.throwIfAborted()
      pick(0)
      go(0)
      choose(0)
      set({ files: sources, counts, sample: !files })
      update([])
      onActive(true)
    } catch (e) {
      if (!c.signal.aborted) fail(tr(e instanceof Error ? e.message : 'Could not process the PDF.'))
    } finally {
      wait('')
      task.current = null
    }
  }
  useEffect(() => {
    show('')
    if (!batch) return
    const c = new AbortController()

    async function render() {
      const { preview } = await import('./redactPdf')
      const image = await preview(batch!.files[index], page, c.signal)
      c.signal.throwIfAborted()
      const reader = new FileReader()
      reader.onload = () => {
        if (!c.signal.aborted) show(String(reader.result))
      }
      reader.onerror = () => {
        if (!c.signal.aborted) show('failed')
      }
      reader.readAsDataURL(image)
    }
    render().catch(() => {
      if (!c.signal.aborted) show('failed')
    })
    return () => {
      c.abort()
    }
  }, [batch, index, page])
  async function download() {
    if (!batch || !reviewed || !masks.length || busy) return
    const c = (task.current = new AbortController())
    wait(tr('Preparing download…'))
    fail('')
    try {
      const { redacted } = await import('./redactPdf')
      const { deliver } = await import('./documentExport')
      await deliver(
        'redacted',
        batch.files.length,
        async (i) => ({
          name: 'redacted-' + String(i + 1).padStart(3, '0') + '.pdf',
          bytes: await redacted(batch.files[i], i, masks, c.signal, (n) =>
            wait(
              tr('Preparing download…') +
                ' ' +
                (i + 1) +
                ' / ' +
                batch.files.length +
                ' · ' +
                n +
                ' / ' +
                batch.counts[i],
            ),
          ),
        }),
        batch.sample,
        () => {},
        c.signal,
      )
    } catch (e) {
      if (!c.signal.aborted)
        fail(
          tr(
            e instanceof Error && e.message === 'Output too large. Split the batch.'
              ? e.message
              : 'Could not process the PDF.',
          ),
        )
    } finally {
      wait('')
      task.current = null
    }
  }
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
        <div ref={toolAlert} role="alert" className="redError">
          {error}
        </div>
      )}
    </>
  )
  if (!batch)
    return (
      <div className="task">
        <div className="panel">
          <input
            hidden
            multiple
            type="file"
            accept=".pdf,application/pdf"
            disabled={!!busy}
            ref={input}
            onChange={(e) => {
              void load(Array.from(e.target.files || []))
              e.target.value = ''
            }}
          />
          <div
            className={'drop' + (drag ? ' dragging' : '')}
            onClick={() => input.current?.click()}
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
            <div className="limits">{tr('Use up to 25 PDFs, 50 MB and 100 pages.')}</div>
          </div>
          <span className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </span>
          {status}
        </div>
        <div className="example mailExample">
          <h2>{tr('Redact repeated areas')}</h2>
          <div className="stampExample">
            {['A', 'B', 'C'].map((v) => (
              <div key={v}>
                PDF {v}
                <i />
                <i className="maskExample" />
                <i />
                <i />
              </div>
            ))}
          </div>
          <p className="mailNote">
            {tr(
              'Draw solid masks over private details. Exported pages are images without searchable text.',
            )}
          </p>
        </div>
      </div>
    )
  const visible = masks.filter((m) => targets(m, index, page))
  const pages = batch.counts.flatMap((n, i) => Array.from({ length: n }, (_, j) => ({ i, j })))
  const uncovered = pages.filter(({ i, j }) => !masks.some((m) => targets(m, i, j)))
  const valid = src && src !== 'failed'
  return (
    <div className="mailEditor excelPdf redactDocs">
      <div className="mailRow">
        <strong>
          {batch.sample ? tr('Free sample') : tr('PDF files')} · {batch.files.length}　{tr('Pages')}{' '}
          · {pages.length}
        </strong>
        <button
          className="link"
          disabled={!!busy}
          onClick={() => {
            set(undefined)
            onActive(false)
            fail('')
          }}
        >
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      {status}
      <fieldset className="mailGrid areaGrid" disabled={!!busy}>
        <div className="mailSettings">
          {selectBox(
            tr('PDF files'),
            batch.files.map((f, i) => i + 1 + ' · ' + f.name),
            index,
            (i) => {
              pick(i)
              go(0)
            },
          )}
          <div className="mailRow">
            <strong>{tr('Pages')}</strong>
            <Pages page={page} total={batch.counts[index]} go={go} />
          </div>
          {valid ? (
            <AreaCanvas
              key={src}
              src={src}
              areas={Object.fromEntries(visible.map((m, i) => [i, m.box]))}
              target="draft"
              label={() => ''}
              onBox={(box) => {
                if (!busy) update([...masks, { file: index, page, scope: scopes[scope], box }])
              }}
            />
          ) : src ? (
            <p ref={toolAlert} role="alert">{tr('Preview unavailable. Try a different PDF.')}</p>
          ) : (
            <span>{tr('Preparing preview…')}</span>
          )}
        </div>
        <section className="mailOutput mailSettings">
          <strong>{tr('Drag on the page to select an area.')}</strong>
          {selectBox(tr('Apply new masks to'), scopes.map(tr), scope, choose)}
          <span className="mailNote">
            {tr('Review every page. Positions scale with the page size.')}
          </span>
          <div className="mailRow">
            <strong>
              {tr('Masks')} · {masks.length}
            </strong>
            <button
              className="link"
              disabled={!masks.length}
              onClick={() => update(masks.slice(0, -1))}
            >
              {tr('Undo')}
            </button>
          </div>
          {!!masks.length && (
            <div className="maskList">
              {masks.map((m, i) => (
                <div className="mailRow" key={i}>
                  <button
                    className="link"
                    onClick={() => {
                      pick(m.file)
                      go(m.page)
                    }}
                  >
                    {i + 1} · {tr(m.scope)}
                    {m.scope !== 'Every page' && ' · ' + (m.file + 1) + ' / ' + (m.page + 1)}
                  </button>
                  <button className="link" onClick={() => update(masks.filter((x) => x !== m))}>
                    {tr('Remove')}
                  </button>
                </div>
              ))}
            </div>
          )}
          {uncovered.length > 0 && (
            <div className="mailWarning">
              {tr('Pages without masks')} · {uncovered.length}{' '}
              <button
                className="link"
                onClick={() => {
                  pick(uncovered[0].i)
                  go(uncovered[0].j)
                }}
              >
                {tr('Show page')}
              </button>
            </div>
          )}
          <p className="mailNote">
            {tr(
              'Draw solid masks over private details. Exported pages are images without searchable text.',
            )}
          </p>
          <label className="option">
            <input
              type="checkbox"
              disabled={!masks.length}
              checked={reviewed}
              onChange={(e) => check(e.target.checked)}
            />
            {tr('I checked the masks and all pages for private details.')}
          </label>
          <button
            className="btn"
            disabled={!reviewed || !valid || !masks.length || !!busy}
            onClick={download}
          >
            <Download />
            {tr(batch.files.length === 1 ? 'Download PDF' : 'Download ZIP')}
          </button>
        </section>
      </fieldset>
    </div>
  )
}
