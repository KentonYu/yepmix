import { toolAlert } from './usage'
import { useEffect, useState, useRef, type PointerEvent } from 'react'
import { tr } from './i18n'
import { Dropdown } from './Dropdown'
import { invoiceFields, type Mode, type Box, type Areas, type Point } from './pdfFinance'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

export type Template = { name: string; areas: Areas }
function key(mode: Mode) {
  return 'ym.pdf.areas.v1.' + mode
}
export function templates(mode: Mode): Template[] {
  try {
    const list: Template[] = JSON.parse(localStorage.getItem(key(mode)) || '[]')
    return list.filter(
      (t) =>
        typeof t.name === 'string' &&
        t.name.trim() &&
        Object.keys(t.areas).length &&
        Object.entries(t.areas).every(
          ([k, v]) =>
            (k === 'page' || invoiceFields.includes(k)) &&
            [v.x, v.y, v.w, v.h].every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
        ),
    )
  } catch {
    return []
  }
}
export function persist(mode: Mode, list: Template[]) {
  localStorage.setItem(key(mode), JSON.stringify(list))
}

export function PdfAreas({
  files,
  mode,
  template,
  list,
  update,
  apply,
  close,
}: {
  files: File[]
  mode: Mode
  template?: Template
  list: Template[]
  update: (list: Template[], name: string) => void
  apply: (areas: Areas) => void
  close: () => void
}) {
  const [areas, set] = useState<Areas>(template?.areas ?? {})
  const [target, select] = useState('page')
  const [name, rename] = useState(template?.name ?? '')
  const [saved, mark] = useState(false)
  const [error, fail] = useState('')
  const [src, image] = useState('')
  const [page, go] = useState(0)
  const [count, pages] = useState(0)
  useEffect(() => {
    const control = new AbortController()
    const signal = control.signal
    image('')
    async function show() {
      const { renderPage } = await import('./stampPreview')
      const bytes = new Uint8Array(await files[0].arrayBuffer())
      signal.throwIfAborted()
      const data = await renderPage(bytes, page, signal, (n) => {
        if (!signal.aborted) pages(n)
      })
      if (!signal.aborted) image(data)
    }
    show().catch(() => {
      if (!signal.aborted) image('failed')
    })
    return () => control.abort()
  }, [files, page])
  function change(next: Areas) {
    set(next)
    mark(false)
    fail('')
  }
  function save() {
    const title = name.trim()
    const next = [...list.filter((t) => t.name !== title), { name: title, areas }]
    try {
      persist(mode, next)
      update(next, title)
      mark(true)
      fail('')
    } catch {
      fail(tr('Could not save in this browser.'))
    }
  }
  const keys = mode === 'invoice' ? ['page', ...invoiceFields] : ['page']
  const label = (k: string) => tr(k === 'page' ? 'Page area' : k)
  const active = Object.keys(areas).length > 0
  return (
    <section className="mailEditor excelPdf">
      <div className="mailRow">
        <strong>
          {tr('Select area')} · {files.length} {tr('PDF files')}
        </strong>
        <button className="link" onClick={close}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      <div className="mailGrid areaGrid">
        <div className="mailSettings">
          <div className="mailRow">
            <span className="mailNote">{files[0].name}</span>
            <div className="mailNav">
              <button
                disabled={!page}
                aria-label={tr('Previous page')}
                onClick={() => go(page - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              {page + 1} / {count || '…'}
              <button
                disabled={page + 1 >= count}
                aria-label={tr('Next page')}
                onClick={() => go(page + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
          {src === 'failed' ? (
            <p ref={toolAlert} role="alert">{tr('Preview unavailable. Try a different PDF.')}</p>
          ) : !src ? (
            <p role="status">{tr('Preparing preview…')}</p>
          ) : (
            <AreaCanvas
              src={src}
              label={label}
              target={target}
              areas={areas}
              onBox={(b) => change({ ...areas, [target]: b })}
            />
          )}
        </div>
        <div className="mailOutput mailSettings">
          <strong>{tr('Drag on the page to select an area.')}</strong>
          <span className="mailNote">
            {tr('The same relative area applies to every page in every file.')}
          </span>
          {mode === 'bank' && <span className="mailNote">{tr('Include the column headers.')}</span>}
          {mode === 'invoice' && (
            <>
              <label>
                {tr('Select a field')}
                <Dropdown
                  label={tr('Select a field')}
                  value={target}
                  onChange={select}
                  options={keys.map((k) => ({
                    value: k,
                    label: label(k) + (areas[k] ? ' ✓' : ''),
                  }))}
                />
              </label>
              <span className="mailNote">
                {tr('Draw around a value to override automatic detection for that field.')}
              </span>
            </>
          )}
          {Object.entries(areas).map(([k]) => (
            <div key={k} className="mailRow">
              <button className="link" onClick={() => select(k)}>
                {label(k)}
              </button>
              <button
                className="link"
                onClick={() => {
                  const next = { ...areas }
                  delete next[k]
                  change(next)
                }}
              >
                {tr('Remove')}
              </button>
            </div>
          ))}
          <label>
            {tr('Template name')}
            <input
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => {
                rename(e.target.value)
                mark(false)
              }}
            />
          </label>
          <span className="mailNote">
            {tr('Only the name and positions are saved in this browser.')}
          </span>
          <button
            className="btn secondary"
            disabled={!active || !name.trim() || saved}
            onClick={save}
          >
            {tr(
              saved
                ? 'Saved'
                : list.some((t) => t.name === name.trim())
                  ? 'Update template'
                  : 'Save template',
            )}
          </button>
          {error && <div ref={toolAlert} role="alert">{error}</div>}
          <button
            className="btn"
            disabled={!active || !src || src === 'failed'}
            onClick={() => apply(areas)}
          >
            {tr('Extract from selection')}
          </button>
        </div>
      </div>
    </section>
  )
}

export function AreaCanvas({
  src,
  areas,
  target,
  label,
  onBox,
}: {
  src: string
  areas: Areas
  target: string
  label: (key: string) => string
  onBox: (box: Box) => void
}) {
  const [draft, draw] = useState<Box>()
  const anchor = useRef<Point | null>(null)
  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const clamp = (n: number) => Math.min(1, Math.max(0, n))
    return {
      x: clamp((e.clientX - rect.left) / rect.width),
      y: clamp((e.clientY - rect.top) / rect.height),
    }
  }
  function box(e: PointerEvent<HTMLDivElement>) {
    const a = anchor.current!,
      b = point(e)
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y),
    }
  }
  return (
    <div
      className="areaCanvas"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        anchor.current = point(e)
      }}
      onPointerMove={(e) => {
        if (e.isPrimary && anchor.current) draw(box(e))
      }}
      onPointerCancel={() => {
        anchor.current = null
        draw(undefined)
      }}
      onPointerUp={(e) => {
        if (!anchor.current || !e.isPrimary) return
        const b = box(e)
        anchor.current = null
        draw(undefined)
        if (b.w > 0.008 && b.h > 0.006) onBox(b)
      }}
    >
      <img draggable={false} src={src} alt={tr('Source page')} />
      {Object.entries(draft ? { ...areas, [target]: draft } : areas).map(([k, b]) => (
        <span
          key={k}
          className={k === target ? 'current' : ''}
          style={{
            left: b.x * 100 + '%',
            top: b.y * 100 + '%',
            width: b.w * 100 + '%',
            height: b.h * 100 + '%',
          }}
          title={label(k)}
        />
      ))}
    </div>
  )
}
