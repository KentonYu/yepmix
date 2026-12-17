import { useLayoutEffect, useRef, useState } from 'react'
import {
  CloudUpload,
  Download,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Printer,
  Plus,
  X,
} from 'lucide-react'
import { Dropdown } from './Dropdown'
import { tr, errorText, locale } from './i18n'
import { readFiles } from './Files.jsx'
import { csv } from './data.js'
import { save } from './download'
import {
  papers,
  sample,
  initial,
  position,
  at,
  token,
  suggest,
  merge,
  type Options,
  type Order,
  type Paper,
  type Sheet,
} from './mailMerge'
import type { Plan, drawLines } from './addressPdf'
import './labels.css'

type Source = { file?: File; sheets: Sheet[] }
type Review = Plan & { draw: typeof drawLines }
const orders: Order[] = ['City first', 'Postal code first', 'Japan']
const addressOrder: Order =
  locale === 'ja'
    ? 'Japan'
    : ['de', 'fr', 'es'].includes(locale)
      ? 'Postal code first'
      : 'City first'
const errorOf = (e: unknown) =>
  errorText(e instanceof Error ? e.message : 'Download failed. Try again.')
const stockNames = Object.entries(papers).map(([value, p]) => ({ value, label: p.name }))
function Example() {
  return (
    <div className="example mailExample">
      <h2>{tr('From spreadsheet to labels')}</h2>
      <div className="mailTable">
        <table>
          <thead>
            <tr>
              {['Name', 'Address', 'City', 'ZIP'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sample.rows.slice(0, 2).map((row) => (
              <tr key={row[0]}>
                {[0, 2, 3, 5].map((i) => (
                  <td key={i}>{row[i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mailSamples">
        {sample.rows.slice(0, 2).map((row) => (
          <div key={row[0]}>
            <b>{row[0]}</b>
            <br />
            {row[2]}
            <br />
            {row[3]} {row[4]} {row[5]}
            <br />
            {row[6]}
          </div>
        ))}
      </div>
      <p className="mailNote">{tr('Print at actual size. Test on plain paper first.')}</p>
    </div>
  )
}
export function AddressLabels({ onActive }: { onActive: (active: boolean) => void }) {
  const [source, setSource] = useState<Source>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [drag, hover] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function load(file?: File) {
    if (!file || busy) return
    wait(true)
    fail('')
    try {
      if (!/\.(xlsx|csv)$/i.test(file.name) || file.size > 10 * 1024 ** 2)
        throw Error('Choose a CSV or XLSX file up to 10 MB.')
      const books = (await readFiles([file])) as { sheets: (Sheet & { error?: string })[] }[]
      const sheets = books[0].sheets.filter((s) => !s.error)
      if (!sheets.length) throw Error('No usable worksheets.')
      setSource({ file, sheets })
      onActive(true)
    } catch (e) {
      fail(errorOf(e))
    } finally {
      wait(false)
    }
  }
  if (source)
    return (
      <Editor
        source={source}
        close={() => {
          setSource(undefined)
          onActive(false)
        }}
      />
    )
  return (
    <div className="task">
      <div className="panel">
        <input
          type="file"
          accept=".csv,.xlsx"
          hidden
          ref={input}
          disabled={busy}
          onChange={(e) => {
            void load(e.target.files?.[0])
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
            if (e.dataTransfer.files.length !== 1) fail(tr('Choose one spreadsheet.'))
            else void load(e.dataTransfer.files[0])
          }}
          onClick={() => input.current?.click()}
        >
          <CloudUpload size={43} />
          <h2>{tr('Drop your address list here')}</h2>
          <div className="actions">
            <button className="btn" disabled={busy}>
              <FileSpreadsheet />
              {tr(busy ? 'Opening file…' : 'Choose spreadsheet')}
            </button>
            <button
              className="link"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation()
                fail('')
                setSource({ sheets: [sample] })
              }}
            >
              {tr('Try a sample')}
            </button>
          </div>
          <div className="limits">
            CSV · XLSX · 10 MB
            <br />
            {tr('Up to 1,000 labels per PDF')}
          </div>
        </div>
        <div className="mailRow">
          <span className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </span>
          <button
            className="link"
            onClick={() => save('addresses.csv', csv(sample), 'text/csv', { sample: true })}
          >
            <Download size={15} />
            {tr('Download template')}
          </button>
        </div>
        {error && (
          <p role="alert" className="redError">
            {error}
          </p>
        )}
      </div>
      <Example />
    </div>
  )
}

function Editor({ source, close }: { source: Source; close: () => void }) {
  const [sheetIndex, pick] = useState(0)
  const sheet = source.sheets[sheetIndex]
  const [order, orderBy] = useState<Order>(addressOrder)
  const [template, write] = useState(() => suggest(sheet.head, order))
  const [opts, set] = useState<Options>({ ...initial, paper: locale === 'en' ? '5160' : 'L7160' })
  const [review, show] = useState<Review>()
  const [failure, fail] = useState('')
  const [busy, wait] = useState(false)
  const [page, jump] = useState(0)
  const [slot, focus] = useState(0)
  const [column, chooseColumn] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  const paper = papers[opts.paper]
  const capacity = paper.cols * paper.rows
  function change(patch: Partial<Options>) {
    set((v) => ({ ...v, ...patch }))
  }
  // Invalidate the previous plan before a new slot or sheet can be displayed or printed.
  useLayoutEffect(() => {
    let live = true
    show(undefined)
    fail('')
    jump(0)
    focus(0)
    const timer = setTimeout(async () => {
      try {
        const batch = merge(sheet, template, opts)
        const { preflight, drawLines } = await import('./addressPdf')
        if (!live) return
        const result = await preflight(batch, opts)
        if (live) show({ ...result, draw: drawLines })
      } catch (e) {
        if (live) fail(errorOf(e))
      }
    }, 130)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [opts, template, sheet])
  function addColumn(i: number) {
    const input = area.current!
    const field = token(sheet.head[i])
    const start = input.selectionStart
    const prefix = template.slice(0, start)
    const text = prefix + (prefix.endsWith('}}') ? ' ' : '') + field
    write(text + template.slice(input.selectionEnd))
    requestAnimationFrame(() => {
      input.focus()
      input.setSelectionRange(text.length, text.length)
    })
  }
  async function download(test = false) {
    if (busy || (!test && (!review || review.overflow.length))) return
    wait(true)
    try {
      const { printPDF } = await import('./addressPdf')
      const bytes = await printPDF(opts, test ? undefined : review)
      await save(test ? 'alignment.pdf' : 'address-labels.pdf', bytes, 'application/pdf', {
        sample: test || !source.file,
        file: source.file,
        sep: JSON.stringify([sheetIndex, template, opts]),
      })
    } catch (e) {
      fail(errorOf(e))
    } finally {
      wait(false)
    }
  }
  function list(
    title: string,
    options: string[],
    value: string,
    onChange: (v: string) => void,
    translate = true,
  ) {
    return (
      <label>
        {tr(title)}
        <Dropdown
          label={tr(title)}
          options={options.map((v, i) => ({ value: String(i), label: translate ? tr(v) : v }))}
          value={String(options.indexOf(value))}
          onChange={(v) => onChange(options[+v])}
        />
      </label>
    )
  }
  const first = page ? 0 : opts.start - 1
  const chosen = review && at(review.batch, opts, page, first + slot)
  const spot = chosen || (review && at(review.batch, opts, page, first))
  const selected = spot && review?.layouts.get(spot.row)
  function turn(n: number) {
    jump(n)
    focus(0)
  }
  return (
    <div className="mailEditor">
      <div className="mailRow">
        <strong>
          <FileSpreadsheet size={18} />
          {source.file?.name || tr('Free sample')}
        </strong>
        <button className="link" disabled={busy} onClick={close}>
          <X size={15} />
          {tr('Start over')}
        </button>
      </div>
      <fieldset className="mailGrid" disabled={busy}>
        <div className="mailSettings">
          {source.sheets.length > 1 &&
            list(
              'Sheet',
              source.sheets.map((s) => s.sheet),
              sheet.sheet,
              (v) => {
                const i = source.sheets.findIndex((t) => t.sheet === v)
                pick(i)
                chooseColumn(0)
                write(suggest(source.sheets[i].head, order))
              },
              false,
            )}
          <label>
            {tr('Label stock')}
            <Dropdown
              label={tr('Label stock')}
              value={opts.paper}
              options={stockNames}
              onChange={(v) => change({ paper: v as Paper, start: 1, offsetX: 0, offsetY: 0 })}
            />
          </label>
          <div className="mailPair">
            {list(
              'First label',
              Array.from({ length: capacity }, (_, i) => String(i + 1)),
              String(opts.start),
              (v) => change({ start: +v }),
              false,
            )}
            {list(
              'Copies per row',
              Array.from({ length: 50 }, (_, i) => String(i + 1)),
              String(opts.copies),
              (v) => change({ copies: +v }),
              false,
            )}
          </div>
          <div className="mailRow">
            <label htmlFor="address-layout">{tr('Label layout')}</label>
            <button className="link" onClick={() => write(suggest(sheet.head, order))}>
              {tr('Auto-fill')}
            </button>
          </div>
          <textarea
            id="address-layout"
            ref={area}
            rows={6}
            value={template}
            onChange={(e) => write(e.target.value)}
            spellCheck={false}
          />
          <div className="mailInsert">
            <Dropdown
              label={tr('Column')}
              options={sheet.head.map((v, i) => ({ value: String(i), label: v }))}
              value={String(column)}
              onChange={(v) => chooseColumn(+v)}
            />
            <button className="link" onClick={() => addColumn(column)}>
              <Plus size={16} />
              {tr('Insert field')}
            </button>
          </div>
          <p className="mailNote">
            {tr('Edit the lines above. Empty fields are skipped. Check the order before printing.')}
          </p>
          <details>
            <summary>
              {tr('Text and alignment')}
              <ChevronDown size={16} />
            </summary>
            <div className="mailPair">
              {list('Address order', [...orders], order, (v) => {
                orderBy(v as Order)
                write(suggest(sheet.head, v as Order))
              })}
              {list(
                'Font size',
                ['8', '9', '10', '11', '12', '14', '16', '18', '20', '24'],
                String(opts.font),
                (v) => change({ font: +v }),
                false,
              )}
            </div>
            <p className="mailNote">{tr('Changing the address order replaces the layout.')}</p>
            <label className="option">
              <input
                type="checkbox"
                checked={opts.bold}
                onChange={(e) => change({ bold: e.target.checked })}
              />
              {tr('Bold first line')}
            </label>
            <label className="option">
              <input
                type="checkbox"
                checked={opts.center}
                onChange={(e) => change({ center: e.target.checked })}
              />
              {tr('Center text')}
            </label>
            <div className="mailPair">
              {(['offsetX', 'offsetY'] as const).map((k, i) => (
                <label key={k}>
                  {tr(i ? 'Down' : 'Right')} · {opts[k]} mm
                  <input
                    type="range"
                    min={-2}
                    max={2}
                    step={0.25}
                    value={opts[k]}
                    onChange={(e) => change({ [k]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
          </details>
          <label className="option">
            <input
              type="checkbox"
              checked={opts.skipDuplicates}
              onChange={(e) => change({ skipDuplicates: e.target.checked })}
            />
            {tr('Skip identical labels')}
          </label>
        </div>
        <section className="mailOutput">
          <div className="mailRow">
            <strong>{tr('Print preview')}</strong>
            {review && (
              <div className="mailNav">
                <button
                  aria-label={tr('Previous page')}
                  disabled={!page}
                  onClick={() => turn(page - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                {page + 1} / {review.batch.pages}
                <button
                  aria-label={tr('Next page')}
                  disabled={page + 1 >= review.batch.pages}
                  onClick={() => turn(page + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            )}
          </div>
          {review && (
            <>
              <div className="mailPreview">
                <svg
                  width={paper.w}
                  height={paper.h}
                  viewBox={'0 0 ' + paper.w + ' ' + paper.h}
                  aria-label={tr('Print preview')}
                  role="img"
                >
                  {Array.from({ length: capacity }, (_, i) => {
                    const record = at(review.batch, opts, page, i)
                    const l = record && review.layouts.get(record.row)
                    const { x, y } = position(paper, i, opts.offsetX, opts.offsetY)
                    const active = record && i === first + slot
                    return (
                      <g
                        className={record ? 'mailSlot' : ''}
                        key={i}
                        transform={'translate(' + x + ' ' + y + ')'}
                        onClick={() => record && focus(i - first)}
                      >
                        <rect
                          x={1}
                          y={1}
                          rx="4"
                          width={paper.width - 2}
                          height={paper.height - 2}
                          fill={
                            record ? (!l ? '#fff1ed' : active ? '#edf4ff' : 'white') : '#f4f5f7'
                          }
                          stroke={active ? '#2864da' : '#cfd6de'}
                          strokeWidth={active ? 2 : 1}
                        />
                        {l &&
                          review.draw(l, opts).map((line, j) => (
                            <text
                              key={j}
                              x={line.x}
                              y={line.y}
                              textLength={line.width}
                              lengthAdjust="spacingAndGlyphs"
                              fontFamily="Arial, sans-serif"
                              fontWeight={line.bold ? 700 : 400}
                              fontSize={line.size}
                            >
                              {line.text}
                            </text>
                          ))}
                      </g>
                    )
                  })}
                </svg>
                <div className="mailZoom">
                  {spot && (
                    <div className="mailRow">
                      <span>
                        {tr('Row')} {spot.row}
                      </span>
                      {selected && <span>{selected.size} pt</span>}
                    </div>
                  )}
                  {selected ? (
                    <div className={opts.center ? 'mailCenter' : ''}>
                      {selected.lines.map((line, i) => (
                        <div key={i}>{line.bold ? <b>{line.text}</b> : line.text}</div>
                      ))}
                    </div>
                  ) : (
                    tr('Some labels do not fit.')
                  )}
                </div>
              </div>
              <div className="mailCounts">
                <b>
                  {tr('Labels')} · {review.batch.labels.length}
                </b>
                <span>
                  {tr('Pages')} · {review.batch.pages}
                </span>
                {!!review.shrunk && (
                  <span>
                    {tr('Auto-fit')} · {review.shrunk}
                  </span>
                )}
                {!!review.batch.blank && (
                  <span>
                    {tr('Blank rows skipped')} · {review.batch.blank}
                  </span>
                )}
                {!!review.batch.duplicates && (
                  <span>
                    {tr('Duplicates skipped')} · {review.batch.duplicates}
                  </span>
                )}
              </div>
              {!!review.batch.incomplete.length && (
                <p role="status" className="mailWarning">
                  {tr('Check blank street or postal code fields before printing.')} {tr('Rows')}{' '}
                  {review.batch.incomplete.slice(0, 12).join(', ')}
                  {review.batch.incomplete.length > 12 ? '…' : ''}
                </p>
              )}
              {!!review.overflow.length && (
                <p role="alert" className="redError">
                  {tr('Some labels do not fit.')} {tr('Rows')}{' '}
                  {review.overflow.slice(0, 12).join(', ')}
                  {review.overflow.length > 12 ? '…' : ''}.{' '}
                  {tr('Shorten the text or choose a larger label.')}
                </p>
              )}
            </>
          )}
          {!review && !failure && <p role="status">{tr('Preparing preview…')}</p>}
          {failure && (
            <p role="alert" className="redError">
              {failure}
            </p>
          )}
          <p className="mailNote">{tr('Print at actual size. Test on plain paper first.')}</p>
          <button
            className="btn"
            disabled={busy || !review || !!review.overflow.length}
            onClick={() => download()}
          >
            <Download />
            {tr(busy ? 'Preparing download…' : 'Download PDF')}
          </button>
          <button className="link" onClick={() => download(true)}>
            <Printer size={16} />
            {tr('Free alignment sheet')}
          </button>
        </section>
      </fieldset>
    </div>
  )
}
