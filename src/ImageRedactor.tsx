import { toolAlert } from './usage'
import { useResultAccess } from './ResultAccess'
import { useMemo } from 'react'
import { save } from './download'
import { Dropdown } from './Dropdown'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  Hand,
  ImagePlus,
  Upload,
  ShieldCheck,
  Brush,
  SquareDashed,
  ScanText,
  Download,
  Undo2,
  Redo2,
  Minus,
  Plus,
  X,
  Check,
  Eye,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { tr, locale } from './i18n'
import {
  box,
  canvas,
  context,
  decode,
  exportPNG,
  mask,
  maxImages,
  maxPixels,
  paint,
  render,
  type Box,
  type Mask,
  type Point,
  type Source,
  type Style,
} from './redaction'
import { scanFaces } from './scanFaces'
import astronaut from './media/astronaut.png'
import { scanImages } from './imageScan'

type Item = { file?: File; source: Source; name: string; masks: Mask[]; redo: Mask[]; hits?: Box[] }
type Drawing = { start: Point; id: number; mark: Mask }
const languages = { en: 'eng', de: 'deu', es: 'spa', fr: 'fra', ja: 'jpn', zh: 'chi_sim' }
const styles: Style[] = ['Mosaic', 'Black', 'Stripes']
function sample() {
  const source = canvas(1040, 550)
  const c = context(source)
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1040, 550)
  c.fillStyle = '#e9f1ff'
  c.fillRect(0, 0, 1040, 108)
  c.fillStyle = '#1854c1'
  c.font = 'bold 33px Arial'
  c.fillText('NORTHLINE', 52, 67)
  c.font = '26px Arial'
  c.fillText('Order #4821', 830, 66)
  c.fillStyle = '#23304a'
  c.font = 'bold 39px Arial'
  c.fillText('Delivery details', 52, 183)
  c.font = '31px Arial'
  for (const [i, [key, value]] of [
    ['Name', 'Alex Morgan'],
    ['Email', 'alex@example.com'],
    ['Phone', '+1 202 555 0148'],
  ].entries()) {
    const y = 257 + i * 70
    c.fillStyle = '#5a677c'
    c.fillText(key, 52, y)
    c.fillStyle = '#162237'
    c.fillText(value, 338, y)
  }
  c.fillStyle = '#e2e7ec'
  c.fillRect(52, 445, 936, 2)
  c.fillStyle = '#24805f'
  c.font = 'bold 27px Arial'
  c.fillText('Ready to ship', 52, 506)
  c.fillStyle = '#26304a'
  c.fillText('$48.00', 896, 506)
  return source
}
function FaceExample() {
  return (
    <div className="example redactExample faceExample">
      <h2>{tr('Face detection')}</h2>
      <img width="512" height="512" src={astronaut} alt="Eileen Collins · NASA" />
      <p>{tr('Select the faces to cover or apply a mask to all matches.')} · NASA</p>
    </div>
  )
}
function Example() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const source = sample()
    render(
      source,
      [
        mask(
          'Mosaic',
          [
            { x: 330, y: 220, w: 272, h: 50 },
            { x: 330, y: 290, w: 324, h: 50 },
            { x: 330, y: 360, w: 252, h: 50 },
          ],
          source,
        ),
      ],
      ref.current!,
    )
  }, [])
  return (
    <div className="example redactExample">
      <h2>{tr('Redacted preview')}</h2>
      <canvas ref={ref} width="1040" height="550" aria-label={tr('Redacted preview')} />
      <p>{tr('New tiles replace the selected pixels. The original image stays on your device.')}</p>
    </div>
  )
}

function Editor({
  item,
  zoom,
  brush,
  style,
  width,
  review,
  pan,
  commit,
  cover,
}: {
  item: Item
  zoom: number
  brush: boolean
  style: Style
  width: number
  review: boolean
  pan: boolean
  commit: (mark: Mask) => void
  cover: (index: number) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const draft = useRef<Drawing | null>(null)
  const shift = useRef<Point | null>(null)
  const { source, masks, hits } = item
  function draw() {
    const el = ref.current!
    render(source, masks, el)
    const c = context(el)
    if (draft.current) paint(c, draft.current.mark)
    if (!review && !draft.current && hits) {
      const scale = source.width / el.getBoundingClientRect().width
      c.lineWidth = Math.max(1, 2 * scale)
      for (const { x, y, w, h } of hits) {
        c.fillStyle = '#ffa60030'
        c.fillRect(x, y, w, h)
        c.strokeStyle = '#ca6400'
        c.strokeRect(x, y, w, h)
      }
    }
  }
  useEffect(() => {
    draft.current = null
    const el = ref.current!
    const view = el.parentElement!
    function fit() {
      const css = getComputedStyle(view)
      const available =
        view.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
      const fitWidth = Math.min(
        available,
        Math.max(available * 0.4, (innerHeight * 0.58 * source.width) / source.height),
      )
      el.style.width = fitWidth * zoom + 'px'
      draw()
    }
    fit()
    const resize = new ResizeObserver(fit)
    resize.observe(view)
    return () => resize.disconnect()
  }, [item, review, zoom, pan])
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(source.width, ((e.clientX - r.left) * source.width) / r.width)),
      y: Math.max(0, Math.min(source.height, ((e.clientY - r.top) * source.height) / r.height)),
    }
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (draft.current || e.button !== 0 || !e.isPrimary) return
    if (pan || review) {
      if (e.pointerType === 'mouse') {
        e.currentTarget.setPointerCapture(e.pointerId)
        shift.current = { x: e.clientX, y: e.clientY }
      }
      return
    }
    const p = point(e)
    const hit = hits?.findIndex(
      (b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h,
    )
    if (hit !== undefined && hit !== -1) {
      cover(hit)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    const mark = mask(style, [], source)
    if (brush)
      mark.stroke = {
        points: [p],
        width: Math.max(
          2,
          Math.ceil((source.width * width) / e.currentTarget.getBoundingClientRect().width),
        ),
      }
    draft.current = { id: e.pointerId, mark, start: p }
    draw()
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (shift.current) {
      e.currentTarget.parentElement!.scrollBy(
        shift.current.x - e.clientX,
        shift.current.y - e.clientY,
      )
      shift.current = { x: e.clientX, y: e.clientY }
      return
    }
    const d = draft.current
    if (!d || d.id !== e.pointerId) return
    const p = point(e)
    if (d.mark.stroke) {
      const s = d.mark.stroke
      const previous = s.points.at(-1)!
      s.points.push(p)
      paint(context(e.currentTarget), {
        ...d.mark,
        stroke: { width: s.width, points: [previous, p] },
      })
    } else {
      d.mark.boxes = [box(d.start, p)]
      draw()
    }
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    const d = draft.current
    if (!d || d.id !== e.pointerId) return
    move(e)
    draft.current = null
    if (d.mark.stroke || d.mark.boxes[0].w * d.mark.boxes[0].h > 4) commit(d.mark)
    else draw()
  }
  return (
    <div className="redViewport">
      <canvas
        ref={ref}
        width={source.width}
        height={source.height}
        className={review || pan ? 'locked' : ''}
        aria-label={tr('Redacted preview')}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onLostPointerCapture={() => {
          shift.current = null
          if (draft.current) {
            draft.current = null
            draw()
          }
        }}
      />
    </div>
  )
}

function blank(source: Source, name: string): Item {
  return { source, name, masks: [], redo: [] }
}
function add(item: Item, m: Mask, hits?: Box[]): Item {
  return { ...item, masks: [...item.masks, m], redo: [], hits }
}
function release(source: Source) {
  if ('close' in source) source.close()
  else source.width = 0
}

export function ImageRedactor({ faces = false }: { faces?: boolean }) {
  const [sensitivity, threshold] = useState('0.7')
  const [detection, detect] = useState(faces ? 'faces' : 'private')
  const faceMode = detection === 'faces'
  function mode(next: string) {
    detect(next)
    if (next !== 'faces' && style === 'Soft blur') setStyle('Mosaic')
    setItems(items.map((it) => ({ ...it, hits: undefined })))
  }
  function trySample() {
    if (!faces) {
      setItems([blank(sample(), 'sample.png')])
      return
    }
    void run(
      'Opening images…',
      async () => {
        const img = new Image()
        img.src = astronaut
        await img.decode()
        const source = canvas(img.naturalWidth, img.naturalHeight)
        context(source).drawImage(img, 0, 0)
        setItems([blank(source, 'NASA.png')])
      },
      'Could not open image.',
    )
  }

  const [items, setItems] = useState<Item[]>([])
  const [index, setIndex] = useState(0)
  const [style, setStyle] = useState<Style>('Mosaic')
  const [pan, setPan] = useState(false)
  const [brush, setBrush] = useState(false)
  const [width, setWidth] = useState(26)
  const [zoom, setZoom] = useState(1)
  const [review, setReview] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [language, setLanguage] = useState<string>(languages[locale])
  const allText = detection === 'all'
  const input = useRef<HTMLInputElement>(null)
  const lock = useRef(false)
  const controller = useRef<AbortController | null>(null)
  const item = items[index]
  const total = items.reduce((sum, x) => sum + (x.hits?.length ?? 0), 0)
  const complete = items.every((x) => x.masks.length)
  const multi = items.length > 1
  const update = (next: Item) => setItems(items.map((it, i) => (i === index ? next : it)))
  function select(n: number) {
    setIndex(n)
    setError('')
    setZoom(1)
    setPan(false)
  }
  async function run(status: string, task: () => Promise<void>, failure: string) {
    if (lock.current) return
    lock.current = true
    setBusy(tr(status))
    setError('')
    try {
      await task()
    } catch (e) {
      setError(
        tr(
          e instanceof Error && e.message === 'size'
            ? 'Use up to 10 images, 12 MB and 16 MP each, 24 MP total.'
            : failure,
        ),
      )
    } finally {
      lock.current = false
      setBusy('')
    }
  }
  async function load(files: File[]) {
    if (!files.length || review) return
    await run(
      'Opening images…',
      async () => {
        if (files.length + items.length > maxImages) throw Error('size')
        const next: Item[] = []
        let available = maxPixels - items.reduce((n, x) => n + x.source.width * x.source.height, 0)
        try {
          for (const file of files) {
            const image = await decode(file, available)
            available -= image.width * image.height
            next.push({ ...blank(image, file.name), file })
          }
        } catch (e) {
          next.forEach((x) => release(x.source))
          throw e
        }
        setItems([...items, ...next])
        select(items.length)
      },
      'Choose a valid PNG, JPEG or WebP image.',
    )
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      )
      if (files.length) {
        e.preventDefault()
        void load(files)
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [items, review])
  useEffect(() => () => controller.current?.abort(), [])
  function remove(all = false) {
    const remaining = items.filter((it, i) => {
      if (all || index === i) {
        release(it.source)
        return false
      }
      return true
    })
    setItems(remaining)
    select(Math.max(0, Math.min(index, remaining.length - 1)))
    setReview(false)
  }
  function undo(redo = false) {
    const from = redo ? item.redo : item.masks,
      to = redo ? item.masks : item.redo
    if (!from.length) return
    const rest = from.slice(0, -1),
      next = [...to, from.at(-1)!]
    update({ ...item, masks: redo ? next : rest, redo: redo ? rest : next, hits: undefined })
  }
  function cover(i: number) {
    const hits = item.hits!
    update(
      add(
        item,
        mask(style, [hits[i]], item.source),
        hits.length > 1 ? hits.filter((_, n) => i !== n) : undefined,
      ),
    )
  }
  function coverAll() {
    setItems(items.map((x) => (x.hits?.length ? add(x, mask(style, x.hits, x.source)) : x)))
    setReview(false)
  }
  function scan() {
    void run(
      faceMode ? 'Loading face detector…' : 'Loading local OCR…',
      async () => {
        const control = new AbortController()
        controller.current = control
        const timer = setTimeout(() => control.abort(), 120000)
        try {
          const progress = (n: number, p: number) =>
            setBusy(tr('Scanning') + ' ' + (n + 1) + ' / ' + items.length + ' · ' + p + '%')
          const result = await Promise.race([
            faceMode
              ? scanFaces(items, Number(sensitivity), progress, control.signal)
              : scanImages(items, language, allText, progress, control.signal),
            new Promise<never>((_, reject) =>
              control.signal.addEventListener('abort', () => reject(Error('aborted')), {
                once: true,
              }),
            ),
          ])
          setItems(items.map((x, i) => ({ ...x, hits: result[i] })))
          const first = result.findIndex((r) => r.length > 0)
          if (first >= 0) {
            select(first)
            setReview(false)
          }
        } finally {
          clearTimeout(timer)
          controller.current = null
        }
      },
      'Scan stopped. Try again or redact manually.',
    )
  }
  const original = useMemo(
    () => (review && complete && !total ? new Blob(items.map((it) => it.file ?? '')) : undefined),
    [review, complete, total, items],
  )
  const access = useResultAccess(
    original,
    items.every((it) => !it.file),
    JSON.stringify(items.map((it) => it.file?.size)),
    0,
    async () =>
      original
        ? {
            file: original,
            sep: JSON.stringify(
              items.map((it) => [
                it.file?.size,
                it.masks.map(({ style, boxes, stroke }) => [style, boxes, stroke]),
              ]),
            ),
          }
        : undefined,
  )
  async function download() {
    await run(
      'Preparing download…',
      async () => {
        if (!complete || !review || total) throw Error()
        let blob: Blob
        if (!multi) blob = await exportPNG(item.source, item.masks)
        else {
          const { zipSync } = await import('fflate')
          const files: Record<string, Uint8Array> = {}
          for (const [i, it] of items.entries()) {
            const png = await exportPNG(it.source, it.masks)
            files['redacted-' + (i + 1) + '.png'] = new Uint8Array(await png.arrayBuffer())
          }
          blob = new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
            type: 'application/zip',
          })
        }
        await save(
          multi ? 'yepmix-redacted.zip' : 'yepmix-redacted.png',
          blob,
          undefined,
          access.identity,
        )
      },
      'Could not export. Try a smaller image.',
    )
  }
  const fileInput = (
    <input
      type="file"
      hidden
      ref={input}
      multiple
      accept="image/png,image/jpeg,image/webp"
      onChange={(e) => {
        void load(Array.from(e.target.files ?? []))
        e.target.value = ''
      }}
    />
  )
  const notice = error && (
    <p className="redError" ref={toolAlert} role="alert">
      {error}
    </p>
  )
  if (!item)
    return (
      <div className="task">
        <div className="panel">
          {fileInput}
          <div
            className={'drop' + (drag ? ' dragging' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              void load(Array.from(e.dataTransfer.files))
            }}
            onClick={() => !busy && input.current?.click()}
          >
            <ImagePlus size={42} />
            <h2>{tr('Drop or paste images here')}</h2>
            <div className="actions">
              <button className="btn" disabled={!!busy}>
                <Upload />
                {busy || tr('Choose images')}
              </button>
              <button
                className="link"
                disabled={!!busy}
                onClick={(e) => {
                  e.stopPropagation()
                  setError('')
                  trySample()
                }}
              >
                {tr('Try a sample')}
              </button>
            </div>
            <div className="limits">
              PNG · JPEG · WebP
              <br />
              {tr('Use up to 10 images, 12 MB and 16 MP each, 24 MP total.')}
            </div>
          </div>
          <p className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </p>
          {notice}
        </div>
        {faces ? <FaceExample /> : <Example />}
      </div>
    )
  const count = item.hits?.length
  return (
    <div className="redactor">
      {fileInput}
      <fieldset disabled={!!busy}>
        <div className="redRow redFiles">
          {multi && (
            <>
              <button
                disabled={!index}
                aria-label={tr('Previous image')}
                onClick={() => select(index - 1)}
              >
                <ChevronLeft />
              </button>
              <b>
                {index + 1} / {items.length}
              </b>
              <button
                disabled={index === items.length - 1}
                aria-label={tr('Next image')}
                onClick={() => select(index + 1)}
              >
                <ChevronRight />
              </button>
            </>
          )}
          <span className="redName">{item.name}</span>
          <small>
            {item.source.width} × {item.source.height} px
          </small>
          {!review && (
            <>
              <button onClick={() => input.current?.click()}>
                <Plus />
                {tr('Add images')}
              </button>
              <button
                aria-label={tr('Remove image')}
                title={tr('Remove image')}
                onClick={() => remove()}
              >
                <X />
              </button>
            </>
          )}
          {multi && !review && <button onClick={() => remove(true)}>{tr('Start over')}</button>}
        </div>
        <div className="redRow redBar">
          {!review ? (
            <>
              <div className="redSegment">
                <button
                  aria-pressed={!brush && !pan}
                  onClick={() => {
                    setBrush(false)
                    setPan(false)
                  }}
                >
                  <SquareDashed />
                  {tr('Rectangle')}
                </button>
                <button
                  aria-pressed={brush && !pan}
                  onClick={() => {
                    if (style === 'Soft blur') setStyle('Mosaic')
                    setBrush(true)
                    setPan(false)
                  }}
                >
                  <Brush />
                  {tr('Brush')}
                </button>
              </div>
              {brush && (
                <input
                  type="range"
                  min="6"
                  max="90"
                  aria-label={tr('Brush size')}
                  value={width}
                  onChange={(e) => setWidth(+e.target.value)}
                />
              )}
              <div className="redSegment">
                {(faceMode && !brush ? [...styles, 'Soft blur' as const] : styles).map((s) => (
                  <button key={s} aria-pressed={s === style} onClick={() => setStyle(s)}>
                    <i className={'swatch ' + s} />
                    {tr(s)}
                  </button>
                ))}
              </div>
              <button
                aria-label={tr('Undo')}
                title={tr('Undo')}
                disabled={!item.masks.length}
                onClick={() => undo()}
              >
                <Undo2 />
              </button>
              <button
                aria-label={tr('Redo')}
                title={tr('Redo')}
                disabled={!item.redo.length}
                onClick={() => undo(true)}
              >
                <Redo2 />
              </button>
            </>
          ) : (
            <b>{tr('Redacted preview')}</b>
          )}
          <div className="redSegment redZoom">
            {!review && (
              <button
                aria-label={tr('Pan')}
                title={tr('Pan')}
                aria-pressed={pan}
                onClick={() => setPan(!pan)}
              >
                <Hand />
              </button>
            )}
            <button
              aria-label={tr('Zoom out')}
              disabled={zoom <= 1}
              onClick={() => setZoom(zoom - 0.5)}
            >
              <Minus />
            </button>
            <button aria-label={tr('Fit')} title={tr('Fit')} onClick={() => setZoom(1)}>
              {zoom === 1 ? tr('Fit') : zoom * 100 + '%'}
            </button>
            <button
              aria-label={tr('Zoom in')}
              disabled={zoom >= 5}
              onClick={() => setZoom(zoom + 0.5)}
            >
              <Plus />
            </button>
          </div>
        </div>
        <p className="redGuide">
          {review
            ? tr('Check every image before sharing. PNG copies omit the original metadata.')
            : tr('Drag on the image to cover private details. Leave a margin around the text.')}
        </p>
        {(style === 'Soft blur' ||
          items.some((x) => x.masks.some((m) => m.style === 'Soft blur'))) && (
          <p className="redGuide blurNotice">
            {tr('Blur can leave people recognizable. Use an opaque mask for private details.')}
          </p>
        )}
        {access.gate(
          <p>
            {items.length} {tr('Files')} · {tr('Limited preview')}
          </p>,
        ) || (
          <Editor
            key={index}
            {...{ item, zoom, brush, style, width, pan }}
            review={review || !!busy}
            commit={(m) => update(add(item, m, item.hits?.length ? item.hits : undefined))}
            cover={cover}
          />
        )}
        <div className="redScan">
          <div className="redRow">
            {faceMode ? (
              <Dropdown
                label={tr('Sensitivity')}
                value={sensitivity}
                onChange={threshold}
                options={[
                  ['0.85', 'High confidence'],
                  ['0.7', 'Balanced'],
                  ['0.5', 'Find more faces'],
                ].map(([value, k]) => ({ value, label: tr(k) }))}
              />
            ) : (
              <Dropdown
                label={tr('Text language')}
                value={language}
                onChange={setLanguage}
                options={Object.entries({
                  eng: 'English',
                  deu: 'Deutsch',
                  spa: 'Español',
                  fra: 'Français',
                  jpn: '日本語',
                  chi_sim: '简体中文',
                }).map(([value, label]) => ({ value, label }))}
              />
            )}
            <Dropdown
              label={tr('Detection mode')}
              value={detection}
              onChange={mode}
              options={[
                { value: 'private', label: tr('Emails, phones and IDs') },
                { value: 'all', label: tr('All text') },
                { value: 'faces', label: tr('Faces') },
              ]}
            />
            <button onClick={scan}>
              <ScanText />
              {tr(
                faceMode
                  ? multi
                    ? 'Find faces in all images'
                    : 'Find faces'
                  : multi
                    ? 'Scan all images'
                    : 'Scan image',
              )}
            </button>
            {total > 0 && (
              <button onClick={coverAll}>
                {tr('Cover all')} ({total})
              </button>
            )}
          </div>
          <p aria-live="polite">
            {count === 0
              ? tr('No matches on this image.') + ' '
              : count
                ? tr(
                    faceMode
                      ? 'Tap a highlighted face to cover it.'
                      : 'Tap a highlighted line to cover it.',
                  ) + ' '
                : ''}
            {tr(
              faceMode
                ? 'Detection can miss faces. Check every image and cover missed faces manually.'
                : 'Local OCR can miss text. Review the result manually.',
            )}
            {!faceMode && !allText && ' ' + tr('Also checks for cards, IP addresses and API keys.')}
          </p>
        </div>
        <div className="redRow redExport">
          <span>
            <Check />
            {tr('Redactions')} ·{' '}
            {item.masks.reduce((sum, m) => sum + (m.stroke ? 1 : m.boxes.length), 0)}
          </span>
          {review ? (
            <>
              <button onClick={() => setReview(false)}>{tr('Edit')}</button>
              {access.full && (
                <button className="btn" onClick={download}>
                  <Download />
                  {tr(multi ? 'Download ZIP' : 'Download PNG')}
                </button>
              )}
            </>
          ) : (
            <>
              <small>
                {total
                  ? tr(
                      faceMode
                        ? 'Cover or dismiss the remaining faces.'
                        : 'Cover the highlighted lines or dismiss the suggestions.',
                    )
                  : !complete
                    ? tr('Add a redaction to each image to export.')
                    : ''}
              </small>
              {total > 0 && (
                <button onClick={() => setItems(items.map((x) => ({ ...x, hits: undefined })))}>
                  {tr('Dismiss suggestions')}
                </button>
              )}
              <button
                className="btn"
                disabled={!complete || !!total}
                onClick={() => {
                  select(0)
                  setReview(true)
                }}
              >
                <Eye />
                {tr('Review export')}
              </button>
            </>
          )}
        </div>
      </fieldset>
      {busy && (
        <div role="status" className="redRow redBusy">
          {busy}
          {controller.current && (
            <button onClick={() => controller.current?.abort()}>{tr('Cancel')}</button>
          )}
        </div>
      )}
      {notice}
    </div>
  )
}
