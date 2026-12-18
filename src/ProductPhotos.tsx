import { toolAlert } from './usage'
import { useEffect, useRef, useState } from 'react'
import {
  ImagePlus,
  Plus,
  Upload,
  Download,
  ShieldCheck,
  X,
  RotateCcw,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { tr } from './i18n'
import { Dropdown } from './Dropdown'
import { save } from './download'
import {
  defaults,
  presets,
  outputSizes,
  label,
  names,
  types,
  placement,
  type Settings,
  type Preset,
} from './photoSettings'
import { inspect, openPhoto, render, processBatch, type Photo } from './photoCanvas'
import cedar from './media/cedar.svg?no-inline'
import neroli from './media/neroli.svg?no-inline'

const accept = 'image/png,image/jpeg,image/webp'
const bytes = (n: number) => (n < 1e6 ? Math.ceil(n / 1000) + ' KB' : (n / 1e6).toFixed(1) + ' MB')
const message = (e: unknown) =>
  tr(
    e instanceof Error && e.constructor === Error
      ? e.message
      : 'Could not export. Try a smaller image.',
  )
async function samples() {
  const files: File[] = []
  for (const [src, name] of [
    [cedar, 'cedar'],
    [neroli, 'neroli'],
  ]) {
    const img = new Image()
    img.src = src
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    c.getContext('2d')!.drawImage(img, 0, 0)
    const blob = await new Promise<Blob>((ok, fail) =>
      c.toBlob((b) => (b ? ok(b) : fail()), 'image/jpeg', 0.97),
    )
    files.push(new File([blob], name + '.jpg', { type: 'image/jpeg' }))
  }
  return files
}

export function ProductPhotos({ onActive }: { onActive: (active: boolean) => void }) {
  const [photos, setPhotos] = useState<Photo[]>([])
  const [idx, select] = useState(0)
  const [s, settings] = useState(defaults)
  const [view, setView] = useState<Preset>('Square')
  const [logo, setLogo] = useState<File>()
  const [busy, wait] = useState('')
  const [error, fail] = useState('')
  const [drag, hover] = useState(false)
  const [preview, show] = useState<{ src: string; bytes: number; error?: string }>()
  const input = useRef<HTMLInputElement>(null)
  const cancel = useRef<AbortController | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  const photo = photos[idx]
  useEffect(() => {
    const row = strip.current
    const item = row?.children[idx] as HTMLElement | undefined
    if (!row || !item) return
    const x = item.offsetLeft
    if (x < row.scrollLeft || x + item.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = x - row.clientWidth / 2 + item.offsetWidth / 2
  }, [idx, photo])
  const sample = !!photo?.sample
  const count = photos.length * s.sizes.length
  const current = s.sizes.includes(view) ? view : s.sizes[0]
  function edit<K extends keyof Settings>(key: K, v: Settings[K]) {
    fail('')
    settings((old) => ({ ...old, [key]: v }))
  }
  function reset() {
    settings(defaults)
    setLogo(undefined)
    setView('Square')
    fail('')
    setPhotos((prev) => prev.map((p) => ({ ...p, focus: 50 })))
  }
  useEffect(() => {
    onActive(!!photo && !sample)
  }, [photo, sample, onActive])
  useEffect(() => () => cancel.current?.abort(), [])
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (cancel.current) return
    const controller = new AbortController()
    cancel.current = controller
    fail('')
    try {
      await task(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) fail(message(e))
    } finally {
      wait('')
      cancel.current = null
    }
  }
  function add(files: File[], demo = false) {
    if (!demo && !files.length) return
    void run(async (signal) => {
      wait(tr('Opening images…'))
      const next = sample || demo ? [] : photos.slice()
      const first = next.length
      const incoming = demo ? await samples() : files
      const total = [...next.map((p) => p.file), ...incoming].reduce((sum, f) => sum + f.size, 0)
      if (first + incoming.length > 100 || total > 240 * 1024 ** 2)
        throw Error('Choose up to 100 images, 240 MB total.')
      for (const [i, file] of incoming.entries()) {
        signal.throwIfAborted()
        wait(tr('Opening images…') + ' ' + (i + 1) + ' / ' + incoming.length)
        try {
          next.push(await inspect(file, demo))
        } catch (e) {
          fail(file.name + ' · ' + message(e))
          return
        }
      }
      signal.throwIfAborted()
      setPhotos(next)
      select(first)
    })
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      if (e.target instanceof HTMLInputElement || !e.clipboardData?.files.length) return
      e.preventDefault()
      add(Array.from(e.clipboardData.files))
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  useEffect(() => {
    show(undefined)
    if (!photo) return
    const ctrl = new AbortController()
    const signal = ctrl.signal

    async function update() {
      let src: ImageBitmap | undefined, mark: ImageBitmap | undefined
      try {
        const output = outputSizes(s).find((o) => o.key === current)!
        src = await openPhoto(photo.file)
        signal.throwIfAborted()
        if (s.mark === 'Logo' && logo) mark = await openPhoto(logo)
        signal.throwIfAborted()
        const blob = await render(src, output, s, photo.focus, mark, signal)
        if (signal.aborted) return
        // Display the encoded result with bounded preview memory, even for 4K PNGs.
        const scale = Math.min(1, 1024 / Math.max(output.width, output.height))
        const display = document.createElement('canvas')
        display.width = Math.max(1, Math.round(output.width * scale))
        display.height = Math.max(1, Math.round(output.height * scale))
        const image = await createImageBitmap(blob)
        try {
          if (!signal.aborted) {
            display.getContext('2d')!.drawImage(image, 0, 0, display.width, display.height)
            show({ src: display.toDataURL(), bytes: blob.size })
          }
        } finally {
          image.close()
          display.width = 0
        }
      } catch (e) {
        if (!signal.aborted) show({ src: '', bytes: 0, error: message(e) })
      } finally {
        src?.close()
        mark?.close()
      }
    }
    const timer = setTimeout(update, 120)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [photo, s, logo, current])
  function download() {
    void run(async (signal) => {
      wait('0 / ' + count)
      const job = await processBatch(photos, s, logo, signal, (n) => wait(n + ' / ' + count))
      signal.throwIfAborted()
      wait(tr('Preparing download…'))
      const activeLogo = s.mark === 'Logo' && logo
      const sources = photos.map((p) => p.file)
      if (activeLogo) sources.push(activeLogo)
      await save(job.name, job.blob, undefined, {
        sample,
        file: new Blob(sources),
        sep: JSON.stringify([
          sources.map((f) => [f.name, f.size]),
          outputSizes(s),
          s.format,
          s.crop ? sizesFocus() : s.padding,
          s.background,
          s.format === 'png' ? null : [s.quality, s.limit],
          s.mark,
          s.mark === 'None'
            ? null
            : [s.position, s.scale, s.opacity, s.mark === 'Text' ? [s.ink, s.text.trim()] : null],
          s.prefix.trim(),
        ]),
      })
    })
  }
  function sizesFocus() {
    return photos.map((p) => p.focus)
  }
  const chooser = (
    <input
      type="file"
      multiple
      hidden
      ref={input}
      accept={accept}
      disabled={!!busy}
      onChange={(e) => {
        add(Array.from(e.target.files ?? []))
        e.target.value = ''
      }}
    />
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
      add(Array.from(e.dataTransfer.files))
    },
  }
  const notice = error && (
    <p className="redError" ref={toolAlert} role="alert">
      {error}
    </p>
  )
  const progress = busy && (
    <div className="photoProgress" role="status">
      {busy}
      {busy !== tr('Preparing download…') && (
        <button className="link" onClick={() => cancel.current?.abort()}>
          {tr('Cancel')}
        </button>
      )}
    </div>
  )
  if (!photo)
    return (
      <div className="task">
        <div className="panel">
          {chooser}
          <div
            className={'drop' + (drag ? ' dragging' : '')}
            {...drop}
            onClick={() => !busy && input.current?.click()}
          >
            <ImagePlus size={42} />
            <h2>{tr('Drop or paste images here')}</h2>
            <div className="actions">
              <button className="btn" disabled={!!busy}>
                <Upload />
                {tr('Choose images')}
              </button>
              <button
                className="link"
                disabled={!!busy}
                onClick={(e) => {
                  e.stopPropagation()
                  add([], true)
                }}
              >
                {tr('Try a sample')}
              </button>
            </div>
            <div className="limits">
              JPG · PNG · WebP
              <br />
              {tr('Choose up to 100 images, 240 MB total.')}
            </div>
          </div>
          <p className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </p>
          {progress}
          {notice}
        </div>
        <div className="example photoExample">
          <h2>{tr('One photo, multiple sizes')}</h2>
          <div>
            {(['Square', 'Portrait'] as const).map((k) => (
              <figure key={k}>
                <img src={cedar} alt="" />
                <figcaption>
                  {tr(k)} · {presets[k].join('×')}
                </figcaption>
              </figure>
            ))}
          </div>
          <p>{tr('Download a ZIP with a folder for each size.')}</p>
        </div>
      </div>
    )

  function menu<K extends keyof Settings>(title: string, k: K, values: string[]) {
    return (
      <label>
        {tr(title)}
        <Dropdown
          value={String(s[k])}
          label={tr(title)}
          options={values.map((v) => ({ value: v, label: tr(v) }))}
          onChange={(v) => edit(k, v as Settings[K])}
        />
      </label>
    )
  }
  function range(title: string, value: number, change: (n: number) => void, min = 0, max = 100) {
    return (
      <label className="photoRange">
        <span>
          {tr(title)} <b>{value}%</b>
        </span>
        <input
          aria-label={tr(title)}
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={(e) => change(+e.target.value)}
        />
      </label>
    )
  }
  function number(title: string, k: 'width' | 'height' | 'limit') {
    return (
      <label>
        {tr(title)}
        <input
          inputMode="numeric"
          maxLength={5}
          placeholder={k === 'limit' ? tr('Optional') : undefined}
          value={s[k]}
          onChange={(e) => edit(k, e.target.value)}
        />
      </label>
    )
  }
  function dimensions(key: Preset) {
    return key === 'Custom size'
      ? { width: +s.width, height: +s.height }
      : { width: presets[key][0], height: presets[key][1] }
  }
  const destination = dimensions(current)
  const filename = names(
    photos.map((p) => p.file),
    s.prefix,
    s.format,
  )[idx]
  const remove = (i: number) => {
    const left = photos.filter((_, j) => i !== j)
    if (!left.length) reset()
    setPhotos(left)
    select(Math.max(0, Math.min(i, left.length - 1)))
    fail('')
  }
  return (
    <div className="photoShell">
      {chooser}
      <div className="photoTop">
        <strong>
          {tr('Images')} · {photos.length} / 100
        </strong>
        <button className="link" disabled={!!busy} onClick={() => input.current?.click()}>
          <Plus size={16} />
          {tr(sample ? 'Use my images' : 'Add images')}
        </button>
        <button
          className="link"
          disabled={!!busy}
          onClick={() => {
            reset()
            setPhotos([])
            select(0)
          }}
        >
          {tr('Clear all')}
        </button>
      </div>
      <fieldset disabled={!!busy} className="photoWork">
        <section className="photoMain">
          <div className={'photoStage' + (drag ? ' dragging' : '')} {...drop}>
            {preview?.src ? (
              <img src={preview.src} alt={tr('Preview')} />
            ) : preview?.error ? (
              <p ref={toolAlert} role="alert">{preview.error}</p>
            ) : (
              <span role="status">{tr('Preparing preview…')}</span>
            )}
          </div>
          <div className="photoDetails">
            <div>
              <b>{photo.file.name}</b>
              <span>
                {label(photo)} · {bytes(photo.file.size)}
              </span>
            </div>
            <div>
              <b>{filename}</b>
              <span>
                {label(destination)} · {preview?.bytes ? bytes(preview.bytes) : '…'}
              </span>
            </div>
          </div>
          {s.sizes.length > 1 && (
            <div className="photoViews">
              {s.sizes.map((k) => (
                <button key={k} aria-pressed={current === k} onClick={() => setView(k)}>
                  {tr(k)}
                </button>
              ))}
            </div>
          )}
          {s.crop && (
            <div className="photoFocus">
              {range('Crop position for this photo', photo.focus, (v) =>
                setPhotos((old) => old.map((p, i) => (i === idx ? { ...p, focus: v } : p))),
              )}
            </div>
          )}
          {placement(photo, destination, s.crop, s.padding, 50).scale > 1.01 && (
            <p className="photoNote">{tr('Enlarging this image may soften details.')}</p>
          )}
          <div className="photoStrip">
            <button
              aria-label={tr('Previous image')}
              disabled={!idx}
              onClick={() => select(idx - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <div ref={strip}>
              {photos.map((p, i) => (
                <button
                  key={i}
                  aria-pressed={idx === i}
                  aria-label={p.file.name}
                  onClick={() => select(i)}
                >
                  <img src={p.thumb} alt="" />
                </button>
              ))}
            </div>
            <button
              aria-label={tr('Next image')}
              disabled={idx === photos.length - 1}
              onClick={() => select(idx + 1)}
            >
              <ChevronRight size={18} />
            </button>
            <button aria-label={tr('Remove image')} onClick={() => remove(idx)}>
              <X size={18} />
            </button>
          </div>
        </section>
        <section className="photoSettings">
          <div className="photoTop">
            <strong>{tr('Export sizes')}</strong>
            <button className="link" onClick={reset}>
              <RotateCcw size={14} />
              {tr('Reset')}
            </button>
          </div>
          <div className="photoSizes" role="group" aria-label={tr('Export sizes')}>
            {(Object.keys(presets) as Preset[]).map((k) => {
              const selected = s.sizes.includes(k)
              return (
                <button
                  key={k}
                  aria-pressed={selected}
                  disabled={selected && s.sizes.length === 1}
                  onClick={() => {
                    edit('sizes', selected ? s.sizes.filter((size) => size !== k) : [...s.sizes, k])
                    if (!selected) setView(k)
                  }}
                >
                  <span>
                    {tr(k)}
                    {selected && <Check size={14} />}
                  </span>
                  {k !== 'Custom size' && <small>{label(dimensions(k))}</small>}
                </button>
              )
            })}
          </div>
          {s.sizes.includes('Custom size') && (
            <div className="photoPair">
              {number('Width (px)', 'width')}
              {number('Height (px)', 'height')}
            </div>
          )}
          <div className="photoViews">
            {[false, true].map((crop) => (
              <button
                aria-pressed={s.crop === crop}
                key={String(crop)}
                onClick={() => edit('crop', crop)}
              >
                {tr(crop ? 'Crop to fill' : 'Fit whole image')}
              </button>
            ))}
          </div>
          {!s.crop && range('Padding', s.padding, (v) => edit('padding', v), 0, 30)}
          <div className="photoPair">
            <label>
              {tr('Format')}
              <Dropdown
                label={tr('Format')}
                value={s.format}
                onChange={(v) =>
                  settings((old) => ({
                    ...old,
                    format: v as Settings['format'],
                    background:
                      v === 'jpeg' && old.background === 'Transparent' ? 'White' : old.background,
                  }))
                }
                options={Object.entries(types).map(([value, label]) => ({ value, label }))}
              />
            </label>
            {menu(
              'Background',
              'background',
              s.format === 'jpeg'
                ? ['White', 'Light gray']
                : ['White', 'Light gray', 'Transparent'],
            )}
          </div>
          {s.format !== 'png' && (
            <div className="photoPair">
              {range('Quality', s.quality, (v) => edit('quality', v), 20, 100)}
              {number('Max KB per image', 'limit')}
            </div>
          )}
          <details open={s.mark !== 'None' || undefined}>
            <summary>
              {tr('Watermark')}
              <ChevronDown size={16} />
            </summary>
            <div className="photoPair">
              {menu('Watermark type', 'mark', ['None', 'Text', 'Logo'])}
              {s.mark !== 'None' &&
                menu('Position', 'position', [
                  'Bottom right',
                  'Bottom left',
                  'Top right',
                  'Top left',
                  'Center',
                ])}
            </div>
            {s.mark === 'Text' && (
              <div className="photoPair">
                <label>
                  {tr('Watermark text')}
                  <input
                    value={s.text}
                    maxLength={80}
                    onChange={(e) => edit('text', e.target.value)}
                  />
                </label>
                {menu('Text color', 'ink', ['White', 'Black'])}
              </div>
            )}
            {s.mark === 'Logo' && (
              <label className="photoLogo">
                {logo?.name || tr('Choose a logo.')}
                <input
                  aria-label={tr('Logo')}
                  type="file"
                  accept={accept}
                  onChange={(e) => {
                    setLogo(e.target.files?.[0])
                    fail('')
                    e.target.value = ''
                  }}
                />
              </label>
            )}
            {s.mark !== 'None' && (
              <>
                <div className="photoPair">
                  {range('Size', s.scale, (v) => edit('scale', v), 5, 70)}
                  {range('Opacity', s.opacity, (v) => edit('opacity', v), 10, 100)}
                </div>
                <p className="photoNote">
                  {tr('Check your marketplace rules before adding a watermark.')}
                </p>
              </>
            )}
          </details>
          <details>
            <summary>
              {tr('Rename files')}
              <ChevronDown size={16} />
            </summary>
            <label>
              {tr('Filename prefix')}
              <input
                maxLength={48}
                placeholder="SKU-001"
                value={s.prefix}
                onChange={(e) => edit('prefix', e.target.value)}
              />
            </label>
            <p className="photoNote">
              {tr('Leave blank to keep original names. A prefix adds sequential numbers.')}
            </p>
          </details>
          <div className="photoTotal">
            <span>
              {count === 1
                ? '1 ' + tr('file')
                : photos.length + ' × ' + s.sizes.length + ' = ' + count + ' ' + tr('files')}
            </span>
            <b>{tr(sample ? 'Free sample' : 'One batch')}</b>
          </div>
          {preview?.error && <p className="photoNote photoWarning">{preview.error}</p>}
          <button className="btn" disabled={!preview?.src || !!busy} onClick={download}>
            <Download />
            {count === 1 ? tr('Download') + ' ' + types[s.format] : tr('Download ZIP')}
          </button>
        </section>
      </fieldset>
      {progress}
      {notice}
    </div>
  )
}
