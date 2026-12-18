import { toolAlert } from './usage'
import { useMemo } from 'react'
import { useResultAccess, sourceFiles } from './ResultAccess'
import { useEffect, useState, useRef } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  Download,
  FileText,
  RotateCw,
  X,
} from 'lucide-react'
import { Dropdown } from './Dropdown'
import { tr, locale } from './i18n'
import { save } from './download'
import {
  defaults,
  tooLarge,
  outputLimit,
  selection,
  type Input,
  type Settings,
  type Mode,
} from './pdfBatchPlan'
import type { Output } from './pdfBatchEngine'
import './reports.css'
import './pdfBatch.css'

const guide = {
  mergepdf: ['Choose the file order', 'Choose pages and rotation', 'Preview the combined PDF'],
  compresspdf: ['Choose scanned PDFs', 'Adjust resolution and quality', 'Compare file sizes'],
  imagepdf: ['Choose JPG or PNG files', 'Set paper size and margins', 'Preview the combined PDF'],
  pdfimages: ['Choose PDF pages', 'Set image format and quality', 'Review the images'],
  pdfcompare: ['Choose two versions', 'Check the file order', 'Review highlighted changes'],
  pdftext: ['Choose PDF pages', 'Choose text language', 'Check the extracted text'],
}
const notice = {
  mergepdf: 'Cropping only hides the margins. Use redaction to remove private data.',
  compresspdf:
    'Image-only copies lose selectable text, forms and links. Check legibility and size before downloading.',
  imagepdf: 'Transparent areas turn white. Images are fitted without stretching.',
  pdfimages: 'Each selected page becomes one image. Multiple images download in a ZIP.',
  pdfcompare:
    'Compare by page position. Red marks darker pixels, blue marks lighter pixels. Review inserted pages separately.',
  pdftext: 'Verify OCR text before use. Pages are separated by file and page number.',
}
const language = {
  eng: 'English',
  deu: 'Deutsch',
  fra: 'Français',
  spa: 'Español',
  jpn: '日本語',
  chi_sim: '简体中文',
}
function bytes(value: number) {
  return value >= 1048576 ? (value / 1048576).toFixed(2) + ' MB' : (value / 1024).toFixed(1) + ' KB'
}
const toOptions = (values: string[]) => values.map((value) => ({ value, label: tr(value) }))
function Preview({ outputs }: { outputs: Output[] }) {
  const [index, pick] = useState(0)
  const [page, go] = useState(0)
  const [src, show] = useState('')
  const [error, fail] = useState(false)
  const current = outputs[index]
  useEffect(() => {
    const task = new AbortController()
    let url = ''
    show('')
    fail(false)
    async function draw() {
      if (current.blob.type === 'application/pdf') {
        const { renderPage } = await import('./stampPreview')
        const data = await current.blob.arrayBuffer()
        task.signal.throwIfAborted()
        const image = await renderPage(new Uint8Array(data), page, task.signal)
        if (!task.signal.aborted) show(image)
      } else {
        url = URL.createObjectURL(current.blob)
        show(url)
      }
    }
    void draw().catch(() => {
      if (!task.signal.aborted) fail(true)
    })
    return () => {
      task.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [current, page])
  return (
    <div className="batchPreview">
      <div className="reportBar">
        {outputs.length > 1 ? (
          <Dropdown
            label={tr('Output file')}
            options={outputs.map((o, i) => ({ value: String(i), label: o.name }))}
            value={String(index)}
            onChange={(v) => {
              pick(+v)
              go(0)
            }}
          />
        ) : (
          <strong>{current.name}</strong>
        )}
        <div className="reportPages">
          <button
            aria-label={tr('Previous page')}
            disabled={!page && !index}
            onClick={() => {
              if (page) go(page - 1)
              else {
                pick(index - 1)
                go(outputs[index - 1].pages - 1)
              }
            }}
          >
            <ChevronLeft size={16} />
          </button>
          {tr('Page')} {page + 1} / {current.pages}
          <button
            aria-label={tr('Next page')}
            disabled={page + 1 === current.pages && index + 1 === outputs.length}
            onClick={() => {
              if (page + 1 < current.pages) go(page + 1)
              else {
                pick(index + 1)
                go(0)
              }
            }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {current.caption && <p role="status">{tr(current.caption[page])}</p>}
      <div className="batchPaper">
        {error ? (
          <p ref={toolAlert} role="alert">{tr('Could not process the PDF.')}</p>
        ) : src ? (
          <img src={src} alt={tr('Preview')} />
        ) : (
          <p role="status">{tr('Preparing preview…')}</p>
        )}
      </div>
    </div>
  )
}
export function PdfBatch({ mode, onActive }: { mode: Mode; onActive: (a: boolean) => void }) {
  const [rows, list] = useState<Input[]>([])
  const [sample, demo] = useState(false)
  const [drag, hover] = useState(false)
  const [o, set] = useState<Settings>({
    ...defaults,
    language: { en: 'eng', de: 'deu', ja: 'jpn', zh: 'chi_sim', es: 'spa', fr: 'fra' }[locale],
  })
  const [outputs, show] = useState<Output[]>([])
  const [text, edit] = useState('')
  const [busy, wait] = useState(false)
  const [progress, step] = useState(0)
  const [error, fail] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const pending = useRef<AbortController | null>(null)
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const photos = mode === 'imagepdf',
    merge = mode === 'mergepdf',
    compare = mode === 'pdfcompare',
    extract = mode === 'pdftext',
    compress = mode === 'compresspdf'
  const total = rows.reduce((s, r) => s + r.file.size, 0)
  const size = outputs.reduce((s, r) => s + r.blob.size, 0)
  function clear() {
    show([])
    fail('')
    edit('')
  }
  function change(next: Input[]) {
    clear()
    list(next)
    onActive(!!next.length)
    if (!next.length) demo(false)
  }
  function update(patch: Partial<Settings>) {
    clear()
    set({ ...o, ...patch })
  }
  function move(i: number, d: number) {
    const next = rows.slice()
    next.splice(i + d, 0, ...next.splice(i, 1))
    change(next)
  }
  function patch(i: number, part: Partial<Input>) {
    change(rows.map((r, n) => (n === i ? { ...r, ...part } : r)))
  }
  function cancel() {
    pending.current?.abort()
    pending.current = null
    wait(false)
    step(0)
  }
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return
    const task = new AbortController()
    pending.current = task
    fail('')
    wait(true)
    step(0)
    try {
      await work(task.signal)
    } catch (e) {
      if (!task.signal.aborted) {
        const msg = e instanceof Error ? e.message : ''
        fail(
          tr(
            [
              tooLarge,
              outputLimit,
              'Check the page range.',
              'Use pages without annotations or links.',
              'Use an unsigned PDF without form fields.',
              'This file is unreadable or password protected.',
              'Use up to 25 OCR pages.',
              'No text found. Try OCR.',
            ].includes(msg)
              ? msg
              : photos
                ? 'Check the image format and size.'
                : 'Could not process the PDF.',
          ),
        )
      }
    } finally {
      if (pending.current === task) {
        pending.current = null
        wait(false)
        step(0)
      }
    }
  }
  function load(files?: File[]) {
    if ((!files && rows.length) || (files && sample && rows.length)) return
    void run(async (signal) => {
      const engine = await import('./pdfBatchEngine')
      const added = files ?? (await engine.example(mode))
      signal.throwIfAborted()
      if (
        !added.length ||
        rows.length + added.length > (compare ? 2 : 25) ||
        total + added.reduce((n, f) => n + f.size, 0) > 50 * 1024 ** 2
      )
        throw Error(tooLarge)
      if (added.some((file) => !(photos ? /\.(png|jpg|jpeg)$/i : /\.pdf$/i).test(file.name)))
        throw Error()
      const next = rows.concat(await engine.inspect(added, mode, signal))
      if (next.reduce((sum, row) => sum + row.pages, 0) > 100) throw Error(tooLarge)
      signal.throwIfAborted()
      change(next)
      demo(!files)
    })
  }
  function prepare() {
    void run(async (signal) => {
      const { prepare } = await import('./pdfBatchEngine')
      const data = await prepare(mode, rows, o, signal, (n) => {
        if (!signal.aborted) step(n)
      })
      const content = extract ? await data[0].blob.text() : ''
      signal.throwIfAborted()
      edit(content)
      show(data)
      requestAnimationFrame(() => result.current?.scrollIntoView({ block: 'start' }))
    })
  }
  const source = useMemo(
    () => (outputs.length && !sample ? sourceFiles(rows.map((r) => r.file)) : undefined),
    [outputs, rows, sample],
  )
  const access = useResultAccess(source, sample, '', 0, async () => {
    if (!extract && !compress && mode !== 'pdfimages')
      return outputs.length === 1 ? { file: outputs[0].blob } : undefined
    const settings = extract ? [o.ocr, o.language] : [o.dpi, compress ? o.quality : null]
    return {
      file: new Blob(rows.map((r) => r.file)),
      sep: JSON.stringify([settings, rows.map((r) => [r.file.size, selection(r.range, r.pages)])]),
    }
  })
  async function download() {
    await run(async (signal) => {
      const { bundle } = await import('./pdfBatchEngine')
      const file = await bundle(outputs)
      signal.throwIfAborted()
      await save(
        file.name,
        extract ? new Blob([text], { type: 'text/plain;charset=utf-8' }) : file.blob,
        file.blob.type,
        access.identity,
      )
    })
  }
  function choice(key: keyof Settings, label: string, values: (string | number)[]) {
    return (
      <div>
        <span>{tr(label)}</span>
        <Dropdown
          disabled={busy}
          label={tr(label)}
          value={String(o[key])}
          options={toOptions(values.map(String))}
          onChange={(v) => update({ [key]: typeof o[key] === 'number' ? Number(v) : v })}
        />
      </div>
    )
  }
  const start = photos ? 'Choose JPG or PNG files' : compare ? 'Choose two versions' : 'Choose PDFs'
  return (
    <section className="pdfBatch">
      <input
        hidden
        ref={picker}
        aria-label={tr(start)}
        type="file"
        multiple
        accept={photos ? '.jpg,.jpeg,.png' : '.pdf'}
        disabled={busy}
        onChange={(e) => {
          if (e.target.files?.length) load(Array.from(e.target.files))
          e.target.value = ''
        }}
      />
      {!rows.length ? (
        <div className="task">
          <div className="panel">
            <div
              className={'drop' + (drag ? ' dragging' : '')}
              onClick={() => !busy && picker.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                hover(true)
              }}
              onDragLeave={() => hover(false)}
              onDrop={(e) => {
                e.preventDefault()
                hover(false)
                if (!busy) load(Array.from(e.dataTransfer.files))
              }}
            >
              <CloudUpload size={42} />
              <h2>{tr(start)}</h2>
              <div className="actions">
                <button
                  disabled={busy}
                  className="btn"
                  onClick={(e) => {
                    e.stopPropagation()
                    picker.current?.click()
                  }}
                >
                  <FileText />
                  {tr('Choose files')}
                </button>
                <button
                  disabled={busy}
                  className="link"
                  onClick={(e) => {
                    e.stopPropagation()
                    load()
                  }}
                >
                  {tr('Try a sample')}
                </button>
              </div>
              <div className="limits">
                {photos ? 'JPG · PNG' : 'PDF'} · {compare ? 2 : 25} {tr('Files')} · 50 MB
                {!photos && ' · 100 ' + tr('Pages')}
              </div>
            </div>
          </div>
          <div className="example batchGuide">
            <h2>{tr('How it works')}</h2>
            <ol>
              {guide[mode].map((s) => (
                <li key={s}>{tr(s)}</li>
              ))}
            </ol>
            <p>{tr(notice[mode])}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="reportBar">
            <strong>
              {sample ? tr('Free sample') : tr('Files')} · {rows.length} · {bytes(total)}
            </strong>
            <div className="batchRow">
              {!sample && (!compare || rows.length < 2) && (
                <button
                  className="lightButton"
                  disabled={busy}
                  onClick={() => picker.current?.click()}
                >
                  {tr('Add files')}
                </button>
              )}
              <button disabled={busy} className="link" onClick={() => change([])}>
                {tr('Start over')}
              </button>
            </div>
          </div>
          <fieldset disabled={busy}>
            {rows.map((r, i) => (
              <div className="batchRow batchSource" key={i}>
                <strong>
                  {i + 1}. {r.file.name}
                </strong>
                {!photos && (
                  <span>
                    {r.pages} {tr('Pages')}
                  </span>
                )}
                {!photos && !compress && !compare && (
                  <input
                    className="pageRange"
                    aria-label={tr('Pages') + ' ' + (i + 1)}
                    value={r.range}
                    placeholder={tr('All pages')}
                    maxLength={400}
                    onChange={(e) => patch(i, { range: e.target.value })}
                  />
                )}
                {(merge || photos) && (
                  <button
                    aria-label={tr('Rotate') + ' ' + (i + 1)}
                    onClick={() => patch(i, { rotate: (r.rotate + 90) % 360 })}
                  >
                    <RotateCw />
                    {r.rotate}°
                  </button>
                )}
                <button
                  aria-label={tr('Move up') + ' ' + (i + 1)}
                  disabled={!i}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp />
                </button>
                <button
                  aria-label={tr('Move down') + ' ' + (i + 1)}
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </button>
                {!sample && (
                  <button
                    aria-label={tr('Remove') + ' ' + (i + 1)}
                    onClick={() => change(rows.filter((_, n) => n !== i))}
                  >
                    <X />
                  </button>
                )}
              </div>
            ))}
            {!photos && !compress && !compare && (
              <p>{tr('Leave blank for all pages or enter a sequence such as 3, 1-2.')}</p>
            )}
            <div className="reportFields">
              {merge && choice('crop', 'Trim each edge (%)', [0, 2, 5, 10, 15, 20])}
              {photos && choice('paper', 'Page size', ['auto', 'A4', 'Letter'])}
              {photos && choice('margin', 'Margin (mm)', [0, 5, 10, 15, 20])}
              {(compress || mode === 'pdfimages') &&
                choice('dpi', 'Resolution (DPI)', [72, 96, 144, 200, 300])}
              {mode === 'pdfimages' && choice('format', 'Format', ['jpg', 'png'])}
              {(compress || photos || (mode === 'pdfimages' && o.format === 'jpg')) &&
                choice('quality', 'JPEG quality (%)', [45, 60, 78, 90, 95])}
              {compare && choice('threshold', 'Pixel tolerance', [0, 12, 24, 48, 80])}
              {extract && (
                <>
                  <div>
                    <span>OCR</span>
                    <Dropdown
                      disabled={busy}
                      label="OCR"
                      value={o.ocr}
                      onChange={(v) => update({ ocr: v as Settings['ocr'] })}
                      options={['auto', 'always', 'never'].map((value, i) => ({
                        value,
                        label: tr(['Scans only', 'Every page', 'Text only'][i]),
                      }))}
                    />
                  </div>
                  {o.ocr !== 'never' && (
                    <div>
                      <span>{tr('Text language')}</span>
                      <Dropdown
                        disabled={busy}
                        label={tr('Text language')}
                        value={o.language}
                        options={Object.entries(language).map(([value, label]) => ({
                          value,
                          label,
                        }))}
                        onChange={(language) => update({ language })}
                      />
                    </div>
                  )}
                  <div>
                    <span>{tr('Format')}</span>
                    <Dropdown
                      disabled={busy}
                      label={tr('Format')}
                      options={toOptions(['TXT', 'Markdown'])}
                      value={o.markdown ? 'Markdown' : 'TXT'}
                      onChange={(v) => update({ markdown: v === 'Markdown' })}
                    />
                  </div>
                </>
              )}
            </div>
            <p>{tr(notice[mode])}</p>
            {!outputs.length && (
              <button
                className="btn batchPrepare"
                disabled={compare && rows.length !== 2}
                onClick={prepare}
              >
                {tr('Prepare preview')}
              </button>
            )}
          </fieldset>
        </>
      )}
      {busy && (
        <div className="reportBar">
          <span role="status">
            {tr('Preparing…')} {progress || ''}
          </span>
          {!outputs.length && (
            <button className="link" onClick={cancel}>
              {tr('Cancel')}
            </button>
          )}
        </div>
      )}
      {error && (
        <p ref={toolAlert} role="alert" className="redError">
          {error}
        </p>
      )}
      <div className="reportAnchor" ref={result}>
        {!!outputs.length &&
          (access.gate(
            <p>
              {tr('Limited preview')} · {outputs.length} {tr('Files')}
            </p>,
          ) || (
            <>
              <div className="reportBar">
                <strong>
                  {extract
                    ? tr('Pages') + ' · ' + outputs[0].pages
                    : bytes(total) + ' → ' + bytes(size)}
                  {compress && ' (' + Math.round((size / total - 1) * 100) + '%)'}
                </strong>
                <button
                  className="btn batchDownload"
                  disabled={busy || (extract && (!text.trim() || text.length > 2000000))}
                  onClick={download}
                >
                  <Download />
                  {tr('Download')} ·{' '}
                  {outputs.length > 1 ? 'ZIP' : outputs[0].name.split('.').pop()?.toUpperCase()}
                </button>
              </div>
              {compress && size >= total && (
                <p role="status">
                  {tr('The result is not smaller. Try a lower resolution or keep your originals.')}
                </p>
              )}
              {extract ? (
                <textarea
                  aria-label={tr('Extracted text')}
                  rows={18}
                  value={text}
                  maxLength={2000000}
                  disabled={busy}
                  onChange={(e) => edit(e.target.value)}
                />
              ) : (
                <Preview outputs={outputs} />
              )}
            </>
          ))}
      </div>
    </section>
  )
}
