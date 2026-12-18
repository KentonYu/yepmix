import { toolAlert } from './usage'
import { useResultAccess } from './ResultAccess'
import './studio.css'
import { save } from './download'
import { checkoutTest } from './mode'
import { useRef, useState, useEffect } from 'react'
import { ArrowRight, Download, FileUp, X } from 'lucide-react'
import { columnChoices } from './csv'
import { Dropdown } from './Dropdown'
import { PartList, number, size } from './PartList'
import { tr } from './i18n'
import { requiresPayment } from './offers'
import { Checkout } from './Checkout'
import type { LargeOptions, LargeResult } from './largeCsv'

const methods = {
  rows: 'Rows per file',
  lines: 'Lines per file',
  bytes: 'Bytes per file',
  files: 'File count',
  column: 'Split by column',
} as const
const delimiters = { ',': 'CSV (,)', '\t': 'Tab', ';': ';', '|': '|', ':': ':', custom: 'Custom' }
function Results({ result, options }: { result: LargeResult; options: LargeOptions }) {
  const [accept, setAccept] = useState(false)
  const { groups, rows, zip, warning } = result
  const accepted = !warning || accept
  const settings = JSON.stringify([
    'large-v1',
    options.method,
    options.amount,
    options.delimiter,
    options.skip,
    options.headers,
  ])
  const access = useResultAccess(result.digest, false, settings)
  return (
    access.gate(
      <p>
        {tr('Limited preview')} · {rows} {tr('Rows')}
      </p>,
    ) || (
      <section className="stBox">
        <h2>
          {tr('Preview files')}
          <small>
            {number.format(rows)} {tr(rows === 1 ? 'row' : 'rows')} · {number.format(groups.length)}{' '}
            {tr(groups.length === 1 ? 'file' : 'files')} · {size(zip.size)}
          </small>
        </h2>
        <p>{tr('Keep the source file unchanged until the download finishes.')}</p>
        <PartList groups={groups} />
        {warning && (
          <div className="warning">
            <p>
              {tr(
                'Some cells could be formulas. Original values will be preserved. Do not open untrusted files in spreadsheet software.',
              )}
            </p>
            <label>
              <input
                type="checkbox"
                checked={accept}
                onChange={(e) => setAccept(e.target.checked)}
              />
              {tr('I understand. Keep the original values.')}
            </label>
          </div>
        )}
        {checkoutTest && requiresPayment('csv', groups.length, false) ? (
          <Checkout
            file={result.digest}
            sep={settings}
            column={0}
            zip={zip}
            count={groups.length}
            accepted={accepted}
            large
          />
        ) : (
          <div className="stRow">
            <button
              className="btn"
              disabled={!accepted}
              onClick={() =>
                save('yepmix-split.zip', zip, undefined, { file: result.digest, sep: settings })
              }
            >
              <Download size={16} />
              {tr('Download ZIP')}
            </button>
          </div>
        )}
      </section>
    )
  )
}

export default function LargeCsv({ file, choose }: { file?: File; choose: (f?: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const manualDelimiter = useRef(false)
  const engine = useRef<Worker | null>(null)
  const [opts, change] = useState({
    method: 'rows' as LargeOptions['method'],
    amount: '100000',
    headers: '1',
    skip: '0',
    prefix: '',
    delimiter: file?.name.toLowerCase().endsWith('.tsv') ? '\t' : ',',
    custom: '',
  })
  const [result, show] = useState<{ result: LargeResult; options: LargeOptions }>()
  const [progress, update] = useState<number>()
  const [error, fail] = useState('')
  const [drag, hover] = useState(false)
  const busy = progress !== undefined
  const [columns, setColumns] = useState<Awaited<ReturnType<typeof columnChoices>>>([])
  const sep = opts.delimiter === 'custom' ? opts.custom : opts.delimiter
  useEffect(() => {
    let current = true
    setColumns([])
    if (file && opts.method === 'column')
      void columnChoices(file, sep, Number(opts.skip), Number(opts.headers)).then((list) => {
        if (current) setColumns(list)
      })
    return () => {
      current = false
    }
  }, [file, opts.method, sep, opts.skip, opts.headers])
  useEffect(() => () => engine.current?.terminate(), [])
  function clear() {
    engine.current?.terminate()
    engine.current = null
    update(undefined)
    show(undefined)
    fail('')
  }
  function select(files: FileList | null) {
    if (!files?.length) return
    clear()
    if (files.length > 1) return fail(tr('Choose one CSV at a time.'))
    const next = files[0]
    if (!manualDelimiter.current)
      change({ ...opts, delimiter: next.name.toLowerCase().endsWith('.tsv') ? '\t' : ',' })
    choose(next)
  }
  function prepare() {
    if (!file || busy) return
    clear()
    const options: LargeOptions = {
      method: opts.method,
      prefix: opts.prefix,
      amount: Number(opts.amount),
      headers: opts.headers === '' ? -1 : Number(opts.headers),
      skip: opts.skip === '' ? -1 : Number(opts.skip),
      delimiter: sep,
    }
    const worker = new Worker(new URL('./largeCsv.worker.ts', import.meta.url), { type: 'module' })
    engine.current = worker
    update(0)
    worker.onerror = () => {
      if (engine.current === worker) {
        clear()
        fail(tr('Could not process this file. Try again with a smaller CSV.'))
      }
    }
    worker.onmessage = ({ data }) => {
      if (engine.current !== worker) return
      if (data.percent != null) {
        update(data.percent)
        return
      }
      clear()
      if (data.error) fail(tr(data.error))
      else show({ result: data.result, options })
    }
    worker.postMessage({ file, options })
  }
  function set(key: keyof typeof opts, value: string) {
    if (key === 'delimiter') manualDelimiter.current = true
    clear()
    change({
      ...opts,
      [key]: value,
      ...(key === 'method'
        ? {
            amount:
              value === 'column'
                ? '1'
                : value === 'files'
                  ? '2'
                  : value === 'bytes'
                    ? '104857600'
                    : '100000',
          }
        : {}),
    })
  }
  function field(key: 'headers' | 'amount' | 'skip' | 'custom' | 'prefix', label: string) {
    const text = key === 'custom' || key === 'prefix'
    return (
      <label className="stField">
        <span>{tr(label)}</span>
        <input
          type={text ? 'text' : 'number'}
          min={key === 'amount' ? 1 : 0}
          maxLength={key === 'custom' ? 1 : 48}
          value={opts[key]}
          onChange={(e) => set(key, e.target.value)}
        />
      </label>
    )
  }
  function dropdown(key: 'method' | 'delimiter', label: string, items: Record<string, string>) {
    return (
      <div className="stField">
        <span>{tr(label)}</span>
        <Dropdown
          label={tr(label)}
          value={opts[key]}
          onChange={(v) => set(key, v)}
          disabled={busy}
          options={Object.entries(items).map(([value, label]) => ({ value, label: tr(label) }))}
        />
      </div>
    )
  }
  return (
    <div className="studio largeCSV">
      <fieldset disabled={busy}>
        <div className="stStart">
          <div className="stImport">
            {file ? (
              <div className="stBox">
                <div className="stRow stTitle">
                  <strong>{file.name}</strong>
                  <button
                    className="stBtn"
                    onClick={() => {
                      clear()
                      choose()
                    }}
                  >
                    <X size={15} />
                    {tr('Start over')}
                  </button>
                </div>
                <p>
                  {size(file.size)}
                  {file.size >= 1024 && ' · ' + number.format(file.size) + ' B'}
                </p>
              </div>
            ) : (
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
                  if (!busy) select(e.dataTransfer.files)
                }}
              >
                <FileUp size={36} />
                <h2>{tr('Large CSV')}</h2>
                <input
                  hidden
                  type="file"
                  aria-label={tr('CSV file')}
                  ref={input}
                  accept=".csv,.tsv,.txt"
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    select(e.target.files)
                    e.target.value = ''
                  }}
                />
                <button className="btn">{tr('Choose file')}</button>
                <small>UTF-8 · CSV · TSV · TXT</small>
              </div>
            )}
            <p>
              {tr(
                'Split multi-gigabyte files locally. The ZIP preserves original values and uses no compression.',
              )}
            </p>
            <small>
              {tr('Use up to 16 GiB, including repeated headers.')}{' '}
              {tr(opts.method === 'column' ? 'Use up to 25,000 files' : 'Use up to 10,000 files')} ·{' '}
              {tr('Preview for free.')}
            </small>
          </div>
          <div className="stBox">
            <h2>{tr('Split options')}</h2>
            <div className="stGrid">
              {dropdown('method', 'Split method', methods)}
              {opts.method === 'column' &&
              columns.length &&
              columns.some((c) => c.value === opts.amount) ? (
                <div className="stField">
                  <span>{tr('Column')}</span>
                  <Dropdown
                    label={tr('Column')}
                    value={opts.amount}
                    onChange={(v) => set('amount', v)}
                    disabled={busy}
                    options={columns}
                  />
                </div>
              ) : (
                field('amount', opts.method === 'column' ? 'Column number' : methods[opts.method])
              )}
              {dropdown('delimiter', 'Delimiter', delimiters)}
              {opts.delimiter === 'custom' && field('custom', 'Custom')}
              {field('skip', 'Skip rows')}
              {field('headers', 'Header rows')}
              {field('prefix', 'File prefix')}
            </div>
            <small>{tr('Headers repeat in every file. Set to 0 for data without headers.')}</small>
            {opts.method === 'column' && (
              <p>{tr('Count columns from 1. Group values appear in file names.')}</p>
            )}
            {opts.method === 'lines' && (
              <p>{tr('Records stay together even if a field spans multiple lines.')}</p>
            )}
            {opts.method === 'bytes' && (
              <small>{tr('The byte limit includes the header and line endings.')}</small>
            )}
            <button className="btn" disabled={!file || !!result || busy} onClick={prepare}>
              {tr('Prepare ZIP')}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </fieldset>
      {busy && (
        <div className="stBox" role="status">
          <div className="stRow stTitle">
            <strong>
              {tr(progress < 50 ? 'Reading CSV' : 'Preparing ZIP')} · {progress}%
            </strong>
            <button className="stBtn" onClick={clear}>
              {tr('Cancel')}
            </button>
          </div>
          <progress max="100" value={progress} aria-label={tr('Preparing ZIP')} />
        </div>
      )}
      {error && (
        <div ref={toolAlert} role="alert" className="stError">
          {error}
        </div>
      )}
      {result && <Results {...result} />}
    </div>
  )
}
