import { Dropdown } from './Dropdown'
import { checkoutTest } from './mode'
import { Checkout, VerifyExport } from './Checkout'
import { requiresPayment } from './offers'
import React, { useContext, useRef, useState, useMemo } from 'react'
import {
  CloudUpload,
  ShieldCheck,
  FileSpreadsheet,
  FileDown,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  X,
  Search,
  Download,
} from 'lucide-react'
import { check, table, save, csv, merge, lookup, compare, split, dedupe } from './data.js'
import { labels, svg, pdf, png, sheet } from './bars.js'
import { tr } from './i18n'

const orders = [
  ['OrderID', 'Store', 'Note'],
  ['00001', 'A', 'demo'],
  ['00002', 'B', 'demo'],
  ['00003', 'C', 'demo'],
  ['00004', 'D', 'demo'],
  ['00005', 'A', 'demo'],
]
const prices = [
  ['SKU', 'Price'],
  ['A01', '12'],
  ['A02', '16'],
  ['A03', '8'],
]
const updated = [
  ['SKU', 'Price'],
  ['A01', '15'],
  ['A02', '16'],
  ['A04', '9'],
]
const customers = [
  ['ID', 'Email', 'Plan'],
  ['001', 'ann@demo.com', 'Basic'],
  ['002', 'jay@demo.com', 'Pro'],
  ['003', 'ann@demo.com', 'Pro'],
  ['004', 'sam@demo.com', 'Basic'],
]
const stock = [
  ['Item ID', 'Stock'],
  ['A01', '45'],
  ['A02', '28'],
  ['A04', '60'],
]
const codes = [
  ['SKU', 'Quantity'],
  ['TEE-NAVY-S', '2'],
  ['TEE-SAGE-M', '3'],
  ['TEE-NAVY-L', '1'],
]
export const specs = {
  'split-excel-by-column': {
    id: 'excel',
    format: 'XLSX',
    sample: [orders],
    caption: 'Split by Store',
    output: '4 workbooks',
    file: 'yepmix-excel.zip',
  },
  'remove-duplicates-csv': {
    id: 'clean',
    format: 'CSV',
    sample: [customers],
    caption: 'Match by Email',
    output: '3 unique rows',
    file: 'yepmix-clean.csv',
  },
  'merge-csv-files': {
    id: 'merge',
    format: 'CSV',
    sample: [orders.slice(0, 3), [orders[0], ...orders.slice(3)]],
    example: orders,
    caption: 'Combine two order files',
    output: '5 rows',
    file: 'yepmix-merged.csv',
  },
  'compare-excel-files': {
    id: 'compare',
    format: 'XLSX',
    sample: [prices, updated],
    caption: 'Match by SKU',
    example: [
      ['SKU', 'Original', 'Updated'],
      ['A01', '12', '15'],
      ['A02', '16', '16'],
      ['A03', '8', '—'],
      ['A04', '—', '9'],
    ],
    output: '3 differences',
    file: 'yepmix-differences.csv',
  },
  'excel-lookup-merge': {
    id: 'lookup',
    format: 'CSV or XLSX',
    sample: [prices, stock],
    caption: 'Match SKU to Item ID',
    example: [
      ['SKU', 'Price', 'Stock'],
      ['A01', '12', '45'],
      ['A02', '16', '28'],
      ['A03', '8', '—'],
    ],
    output: '2 matches',
    file: 'yepmix-lookup.xlsx',
  },
  'bulk-barcode-generator': {
    id: 'bars',
    format: 'CSV or XLSX',
    sample: [codes],
    caption: 'Copies by quantity',
    output: '6 labels',
    file: 'yepmix-labels.pdf',
  },
}
function Preview({ head, rows, limit = 20 }) {
  return (
    <div className="tableWrap">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td
                  key={j}
                  className={
                    j === 0 && ['Changed', 'Removed', 'Added'].includes(v) ? v.toLowerCase() : ''
                  }
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <p>
          {tr('Rows')} 1–{limit} / {rows.length.toLocaleString()}
        </p>
      )}
    </div>
  )
}
function Example({ spec }) {
  const [head, ...rows] = spec.example || spec.sample[0]
  return (
    <div className="example">
      <h2>
        {tr('Example')} <span>{tr(spec.caption)}</span>
      </h2>
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{tr('Output')}</h3>
      <div className="sampleFile">
        <FileDown size={19} />
        {spec.file}
        <span>{tr(spec.output)}</span>
      </div>
    </div>
  )
}
export function readFiles(files) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./import.worker.js', import.meta.url), {
      type: 'module',
    })
    const done = (error) => {
      clearTimeout(timer)
      worker.terminate()
      if (error) reject(new Error(error))
    }
    const timer = setTimeout(() => done('Import timed out. Try a smaller file.'), 30000)
    worker.onerror = () => done('Import failed. Check the file format and try again.')
    worker.onmessage = ({ data }) => {
      done(data.error)
      if (data.data) resolve(data.data)
    }
    worker.postMessage(files)
  })
}
export default function Files({ slug, onActive }) {
  const spec = specs[slug],
    { id, format } = spec
  const [books, setBooks] = useState([]),
    [sample, demo] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [drag, hover] = useState(false),
    [version, reset] = useState(0)
  const input = useRef()
  const [paste, typing] = useState('')
  function submitCodes() {
    const rows = paste
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean)
      .map((v) => [v])
    if (!rows.length || rows.length > 2000) {
      fail('Enter 1–2,000 codes, one per line.')
      return
    }
    demo(false)
    typing('')
    change([
      {
        name: 'Pasted codes',
        index: 0,
        size: 0,
        sheets: [{ head: ['Code'], rows, sheet: 'Data' }],
      },
    ])
  }
  const max = id === 'merge' ? 20 : spec.sample.length
  const extensions = format === 'CSV' ? '.csv' : format === 'XLSX' ? '.xlsx' : '.csv,.xlsx'
  function change(list) {
    setBooks(list)
    onActive(list.length > 0)
    reset((v) => v + 1)
    fail('')
  }
  async function add(files) {
    if (busy || !files.length) return
    wait(true)
    fail('')
    try {
      check(files.length + books.length <= max, 'Choose up to ' + max + ' file(s) in total.')
      check(
        files.every((f) => extensions.split(',').some((x) => f.name.toLowerCase().endsWith(x))),
        'Choose ' + format + ' files.',
      )
      check(
        [...books, ...files].reduce((s, f) => s + f.size, 0) <= 10485760,
        'Use up to 10 MiB in total.',
      )
      const parsed = await readFiles(files)
      const data = parsed.map((book) => ({
        ...book,
        index: book.sheets.findIndex((s) => !s.error),
      }))
      demo(false)
      change([...books, ...data])
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  function move(i, j) {
    if (busy) return
    const copy = books.slice()
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
    change(copy)
  }
  const files = useMemo(() => books.map((b) => ({ ...b.sheets[b.index], name: b.name })), [books])
  const open = () => input.current.click()
  const alert = error && (
    <div role="alert" className="alert">
      {tr(error)}
    </div>
  )
  const picker = (
    <input
      type="file"
      ref={input}
      accept={extensions}
      multiple={max > 1}
      hidden
      onChange={(e) => {
        add([...e.target.files])
        e.target.value = ''
      }}
    />
  )
  const dropEvents = {
    onDragOver: (e) => {
      e.preventDefault()
      hover(true)
    },
    onDragLeave: () => hover(false),
    onDrop: (e) => {
      e.preventDefault()
      hover(false)
      add([...e.dataTransfer.files])
    },
  }
  if (!books.length) {
    return (
      <div className="task">
        {picker}
        <div className="panel">
          <div className={'drop' + (drag ? ' dragging' : '')} {...dropEvents} onClick={open}>
            <CloudUpload size={48} />
            <h2>
              {busy ? tr('Reading files…') : tr(max === 1 ? 'Drop a file here' : 'Drop files here')}
            </h2>
            <div className="actions">
              <button className="btn" disabled={busy}>
                {tr(max > 1 ? 'Choose files' : 'Choose file')}
              </button>
              <button
                className="link"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation()
                  demo(true)
                  change(
                    spec.sample.map((m, i) => ({
                      name: 'Sample ' + (i + 1) + (format === 'XLSX' ? '.xlsx' : '.csv'),
                      size: 0,
                      index: 0,
                      sheets: [{ ...table(m), sheet: 'Data' }],
                    })),
                  )
                }}
              >
                {tr('Try a sample')}
              </button>
            </div>
            <p className="limits">
              {max === 20 ? '2–20 ' : max === 2 ? '2 × ' : ''}
              {format === 'CSV' ? 'UTF-8 CSV' : tr(format)} · {tr('Headers required')} · 10 MiB
            </p>
          </div>
          {id === 'bars' && (
            <details className="paste">
              <summary>
                {tr('Paste codes instead')} <ChevronDown size={16} />
              </summary>
              <textarea
                aria-label="Codes, one per line"
                maxLength={100000}
                placeholder={tr('One code per line') + '\nTEE-NAVY-S\nTEE-SAGE-M'}
                value={paste}
                onChange={(e) => typing(e.target.value)}
              />
              <button className="btn" disabled={busy} onClick={submitCodes}>
                {tr('Generate labels')}
              </button>
            </details>
          )}
          {alert}
          <div className="trust">
            <ShieldCheck size={16} />
            {tr('Your files never leave your browser.')}
          </div>
        </div>
        <Example spec={spec} />
      </div>
    )
  }
  return (
    <div className="workspace" {...dropEvents} inert={busy}>
      {picker}
      <div className="rowTop">
        <h2>{tr(sample ? 'Sample data' : 'Your files')}</h2>
        <button
          disabled={busy}
          className="link"
          onClick={() => {
            change([])
            demo(false)
          }}
        >
          {tr('Start over')}
        </button>
      </div>
      {books.map((b, i) => (
        <div className="fileRow" key={i}>
          <FileSpreadsheet size={21} />
          <div>
            <h3>
              {max === 2
                ? (id === 'compare' ? ['Original', 'Updated'] : ['Main', 'Lookup'])[i] + ' · '
                : ''}
              {b.name}
            </h3>
            <span>
              {files[i].rows?.length.toLocaleString()} {tr('rows')} · {files[i].head?.length}{' '}
              {tr('columns')}
            </span>
          </div>
          {b.sheets.length > 1 && (
            <Dropdown
              label={'Worksheet ' + (i + 1)}
              value={String(b.index)}
              onChange={(value) =>
                change(books.map((v, j) => (i === j ? { ...b, index: Number(value) } : v)))
              }
              options={b.sheets.map((s, k) => ({
                value: String(k),
                label: s.sheet + (s.error ? ' — ' + s.error : ''),
                disabled: !!s.error,
              }))}
            />
          )}
          {i > 0 && (
            <button aria-label={'Move file ' + (i + 1) + ' up'} onClick={() => move(i, i - 1)}>
              <ArrowUp size={17} />
            </button>
          )}
          {i + 1 < books.length && (
            <button aria-label={'Move file ' + (i + 1) + ' down'} onClick={() => move(i, i + 1)}>
              <ArrowDown size={17} />
            </button>
          )}
          <button
            aria-label={'Remove file ' + (i + 1)}
            onClick={() => change(books.filter((_, j) => j !== i))}
          >
            <X size={17} />
          </button>
        </div>
      ))}
      {books.length < max && (
        <button className="link add" disabled={busy} onClick={open}>
          {busy ? tr('Reading files…') : '+ ' + tr('Choose files')}
        </button>
      )}
      {alert}
      {books.length >= spec.sample.length && (
        <Workspace key={version} {...{ files, spec, sample }} />
      )}
      <div className="workspaceFoot">
        <span>
          <ShieldCheck size={16} />
          {tr('Processed locally')}
        </span>
        <button onClick={() => change([])}>{tr('Clear files')}</button>
      </div>
    </div>
  )
}
function Groups({ groups, ext }) {
  const [filter, search] = useState('')
  const shown = groups.filter((g) => g.name.toLowerCase().includes(filter.toLowerCase()))
  return (
    <>
      <div className="groupHeading">
        <h3>
          {groups.length} {tr('groups')}
        </h3>
        <label className="search">
          <Search size={16} />
          <input
            placeholder={tr('Search groups')}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="groups">
        <div className="groupRow">
          <span>{tr('Value')}</span>
          <span>{tr('File name')}</span>
          <span>{tr('Rows')}</span>
        </div>
        {shown.map((g) => (
          <Group key={g.name} g={g} ext={ext} />
        ))}
        {!shown.length && <p>No matching groups.</p>}
      </div>
    </>
  )
}
function Group({ g, ext }) {
  const [open, toggle] = useState(false)
  return (
    <details onToggle={(e) => toggle(e.target.open)}>
      <summary className="groupRow">
        <strong>{g.value || '(blank)'}</strong>
        <span>
          {g.name}.{ext}
        </span>
        <span>{g.rows.length}</span>
        <ChevronDown size={16} />
      </summary>
      {open && <Preview {...g} limit={3} />}
    </details>
  )
}
const Identity = React.createContext(null)
function DownloadButton({ name, build, children }) {
  const identity = useContext(Identity)
  const verify = useContext(VerifyExport)
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  return (
    <>
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          wait(true)
          fail('')
          try {
            if (verify && !(await verify())) return
            await save(name, await build(), undefined, identity)
          } catch (e) {
            fail(e.message)
          } finally {
            wait(false)
          }
        }}
      >
        <Download size={16} />
        {busy ? 'Preparing…' : children}
      </button>
      {error && <span role="alert">{tr(error)}</span>}
    </>
  )
}
async function zip(entries) {
  const { zip } = await import('fflate')
  return new Promise((resolve, reject) =>
    zip(Object.fromEntries(entries), { level: 1 }, (err, bytes) =>
      err ? reject(err) : resolve(bytes),
    ),
  )
}
async function exportGroups(groups, excel, safe) {
  const make = excel
    ? (await import('./excel.js')).workbook
    : (g) => new TextEncoder().encode(csv(g, safe))
  return zip(groups.map((g) => [g.name + (excel ? '.xlsx' : '.csv'), make(g)]))
}
function Workspace({ files, spec, sample }) {
  const { id } = spec,
    [left, right] = files
  const grouping = id === 'excel',
    pair = ['compare', 'lookup'].includes(id)
  const [opts, set] = useState({
    a: (grouping && sample) || (id === 'clean' && sample) ? 1 : 0,
    b: 0,
    method: 'column',
    size: 1000,
    keep: 'first',
    dupes: 'stop',
    format: 'CODE128',
    paper: 'A4',
    scale: '3',
    quantity: sample && id === 'bars' ? 1 : null,
    safe: true,
  })
  const [view, show] = useState('all')
  const [query, search] = useState('')
  const [raw, expand] = useState(false)
  const columnTable = id === 'lookup' ? right : left
  const candidates = columnTable.head
    .map((_, i) => i)
    .filter((i) => id !== 'lookup' || i !== opts.b)
  const cols = opts.cols ?? (id === 'clean' && sample ? [1] : candidates)
  function update(k, v) {
    set({ ...opts, [k]: v, ...(k === 'b' ? { cols: undefined } : {}) })
    show('all')
  }
  function select(label, key, values, indexed = false) {
    return (
      <label>
        {tr(label)}
        <Dropdown
          label={tr(label)}
          value={String(opts[key] ?? '')}
          onChange={(v) => update(key, indexed ? (v === '' ? null : Number(v)) : v)}
          options={values.map(([v, title]) => ({
            value: String(v),
            label: indexed && v !== '' ? title : tr(title),
          }))}
        />
      </label>
    )
  }
  const fields = (t) => t.head.map((h, i) => [i, h])
  const toggle = (k, label) => (
    <label className="check">
      <input type="checkbox" checked={!!opts[k]} onChange={(e) => update(k, e.target.checked)} />
      {tr(label)}
    </label>
  )
  const out = useMemo(() => {
    try {
      switch (id) {
        case 'excel':
          return { groups: split(left, opts.a, opts) }
        case 'merge':
          return { result: merge(files, opts) }
        case 'lookup':
          return { result: lookup(left, right, opts.a, opts.b, cols, opts) }
        case 'compare':
          return { result: compare(left, right, opts.a, opts.b, opts) }
        case 'clean': {
          const { kept, removed, audit } = dedupe(left, cols, opts)
          return { result: kept, removed, audit }
        }
        case 'bars':
          return { bar: labels(left, opts.a, opts) }
      }
    } catch (e) {
      return { error: e.message }
    }
  }, [files, opts])
  const { groups, result, bar, removed, error } = out
  const secondary = removed || result?.missing
  const label = removed ? 'removed' : 'unmatched'
  const ext = id === 'excel' ? 'xlsx' : 'csv'
  // Bill the main input, even if the user hides unmatched rows. Count printed
  // copies for barcodes, and actual output groups for both Excel split modes.
  const count = groups?.length ?? bar?.total ?? left.rows.length
  const gated = checkoutTest && !error && requiresPayment(id, count, sample)
  const settings = JSON.stringify(
    id === 'excel'
      ? opts.method === 'rows'
        ? ['rows', Number(opts.size)]
        : ['column', opts.a, !!opts.trim, !!opts.fold]
      : id === 'lookup'
        ? [opts.a, opts.b, cols, opts.dupes, !!opts.trim, !!opts.fold, !!opts.inner]
        : id === 'bars'
          ? [opts.a, opts.quantity, opts.format]
          : [id, opts, cols],
  )
  // This blob is only used for the salted local digest, never sent to the Worker.
  const local = useMemo(
    () =>
      !sample
        ? new Blob([JSON.stringify(files.map(({ sheet, head, rows }) => [sheet, head, rows]))])
        : null,
    [files, sample],
  )
  const downloads = (content) =>
    gated ? (
      <Checkout
        key={settings}
        tool={id}
        count={count}
        file={local}
        column={0}
        sep={settings}
        accepted
      >
        {content}
      </Checkout>
    ) : (
      <Identity.Provider value={{ file: local, sep: settings, sample }}>
        {content}
      </Identity.Provider>
    )
  const download = groups && (
    <div className="export">
      <strong>
        {groups.length} {ext.toUpperCase()} {tr('files')}
      </strong>
      <DownloadButton
        name={spec.file}
        build={() => exportGroups(groups, id === 'excel', opts.safe)}
      >
        {tr('Download ZIP')}
      </DownloadButton>
      {id === 'excel' && (
        <DownloadButton
          name="yepmix-worksheets.xlsx"
          build={async () => (await import('./excel.js')).combinedWorkbook(groups)}
        >
          {tr('One workbook')}
        </DownloadButton>
      )}
    </div>
  )
  const extra = secondary?.rows.length > 0
  const preview =
    result &&
    (view === 'other'
      ? secondary
      : view === 'all'
        ? result
        : { ...result, rows: result.rows.filter((r) => r[0] === view) })
  const filtered =
    preview && query
      ? {
          ...preview,
          rows: preview.rows.filter((row) =>
            row.some((cell) => cell.toLowerCase().includes(query.toLowerCase())),
          ),
        }
      : preview
  return (
    <>
      <button className="previewToggle" aria-expanded={raw} onClick={() => expand(!raw)}>
        {tr(raw ? 'Hide source rows' : 'Preview source rows')} <ChevronDown size={15} />
      </button>
      {raw &&
        files.map((f, i) => (
          <div key={i}>
            <p>{f.name}</p>
            <Preview {...f} limit={5} />
          </div>
        ))}
      {id !== 'merge' && (
        <div className="controls">
          {id === 'excel' &&
            select('Split method', 'method', [
              ['column', 'By column'],
              ['rows', 'By row count'],
            ])}
          {opts.method === 'rows' && (
            <label>
              {tr('Rows per file')}
              <input
                type="number"
                min="1"
                step="1"
                value={opts.size}
                onChange={(e) => update('size', e.target.value)}
              />
            </label>
          )}
          {id !== 'clean' &&
            opts.method !== 'rows' &&
            select(
              grouping ? 'Split by' : pair ? 'First key' : 'Barcode column',
              'a',
              fields(left),
              true,
            )}
          {pair && select('Second key', 'b', fields(right), true)}
          {id === 'clean' &&
            select('When rows match', 'keep', [
              ['first', 'Keep first'],
              ['last', 'Keep last'],
              ['none', 'Remove all copies'],
            ])}
          {id === 'lookup' &&
            select('Duplicate lookup keys', 'dupes', [
              ['stop', 'Stop and review'],
              ['first', 'Use first match'],
              ['last', 'Use last match'],
            ])}
          {id === 'bars' && (
            <>
              {select('Barcode type', 'format', [
                ['CODE128', 'Code 128'],
                ['EAN13', 'EAN-13'],
                ['UPC', 'UPC-A'],
                ['UPCE', 'UPC-E'],
                ['EAN8', 'EAN-8'],
                ['CODE39', 'Code 39'],
                ['codabar', 'Codabar'],
                ['ITF', 'ITF'],
                ['ITF14', 'ITF-14'],
                ['POSTNET', 'POSTNET'],
              ])}
              {select('Copies per row', 'quantity', [['', 'One per row'], ...fields(left)], true)}
              {select('Paper', 'paper', [
                ['A4', 'A4'],
                ['Letter', 'US Letter'],
                ['5160', '5160 · 3 × 10'],
                ['L7160', 'L7160 · 3 × 7'],
                ['thermal', '2 × 1 in'],
                ['large', '4 × 2 in'],
              ])}
              {select('Image scale', 'scale', [
                ['2', '2×'],
                ['3', '3×'],
                ['4', '4×'],
              ])}
            </>
          )}
        </div>
      )}
      {['clean', 'lookup'].includes(id) && (
        <fieldset>
          <legend>{tr(id === 'clean' ? 'Compare columns' : 'Fields to append')}</legend>
          <div className="checks">
            <button
              className="link"
              onClick={() => update('cols', cols.length === candidates.length ? [] : candidates)}
            >
              {tr(cols.length === candidates.length ? 'Clear all' : 'Select all')}
            </button>
            {candidates.map((i) => (
              <label className="check" key={i}>
                <input
                  type="checkbox"
                  checked={cols.includes(i)}
                  onChange={() =>
                    update(
                      'cols',
                      cols.includes(i)
                        ? cols.filter((v) => v !== i)
                        : [...cols, i].sort((a, b) => a - b),
                    )
                  }
                />
                {columnTable.head[i]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="checks">
        {id === 'merge' ? (
          <>
            {toggle('union', 'Include all columns')}
            {toggle('source', 'Add source file')}
            {toggle('distinct', 'Remove duplicate rows')}
          </>
        ) : (
          id !== 'bars' &&
          opts.method !== 'rows' && (
            <>
              {toggle('trim', 'Trim spaces')}
              {toggle('fold', 'Ignore case')}
            </>
          )
        )}
        {id === 'compare' && toggle('shared', 'Compare shared fields only')}
        {id === 'lookup' && toggle('inner', 'Matched rows only')}
        {id === 'clean' && toggle('skipBlank', 'Keep blank keys')}
      </div>
      {error && (
        <p role="alert" className="alert">
          {tr(error)}
        </p>
      )}
      {id !== 'excel' && id !== 'bars' && opts.method !== 'rows' && (
        <div className="checks">
          {toggle('safe', 'Protect CSV from formulas')}
          <span>{tr('Prefix formula-like text with an apostrophe.')}</span>
        </div>
      )}
      {['excel', 'lookup', 'compare'].includes(id) && (
        <p className="hint">
          {tr(
            'Excel values are read and exported as displayed text. Formulas, formatting and charts are not copied.',
          )}
        </p>
      )}
      {groups && (
        <>
          <Groups groups={groups} ext={ext} />
          {downloads(download)}
        </>
      )}
      {result && (
        <>
          <div className="groupHeading">
            <h3 aria-live="polite">
              {result.rows.length.toLocaleString()}{' '}
              {tr(result.counts ? 'differences' : 'output rows')}
              {removed ? ' · ' + removed.rows.length + ' ' + tr('removed') : ''}
              {result.missing
                ? ' · ' +
                  result.hits +
                  ' ' +
                  tr('matched') +
                  ' · ' +
                  result.missing.rows.length +
                  ' ' +
                  tr('unmatched')
                : ''}
            </h3>
            {(extra || result.counts) && (
              <Dropdown
                label="Preview rows"
                value={view}
                onChange={show}
                options={[
                  { value: 'all', label: tr('All results') },
                  ...(extra ? [{ value: 'other', label: tr(label) }] : []),
                  ...Object.entries(result.counts ?? {}).map(([k, v]) => ({
                    value: k,
                    label: k + ' (' + v + ')',
                  })),
                ]}
              />
            )}
          </div>
          <div className="filterRows">
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                aria-label="Search preview"
                placeholder={tr('Search preview')}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {query && <span>{filtered.rows.length} found · Downloads include all results</span>}
          </div>
          <Preview {...filtered} />
          {downloads(
            <>
              <div className="export">
                <strong>{tr('Full results')}</strong>
                <DownloadButton
                  name={spec.file.replace('.xlsx', '.csv')}
                  build={() => csv(result, opts.safe)}
                >
                  {tr('Download CSV')}
                </DownloadButton>
                <DownloadButton
                  name={spec.file.replace('.csv', '.xlsx')}
                  build={async () => (await import('./excel.js')).workbook(result)}
                >
                  {tr('Download Excel')}
                </DownloadButton>
              </div>
              {extra && (
                <div className="export">
                  <strong>
                    {secondary.rows.length} {tr(label)}
                  </strong>
                  <DownloadButton
                    name={'yepmix-' + label + '.csv'}
                    build={() => csv(secondary, opts.safe)}
                  >
                    {tr('Download CSV')} · {tr(label)}
                  </DownloadButton>
                  {out.audit && (
                    <DownloadButton
                      name="yepmix-decisions.csv"
                      build={() => csv(out.audit(), opts.safe)}
                    >
                      {tr('Decision report')}
                    </DownloadButton>
                  )}
                </div>
              )}
            </>,
          )}
        </>
      )}
      {bar && (
        <>
          <h3>
            {bar.total} {tr(bar.total === 1 ? 'label' : 'labels')} · {bar.bad.length}{' '}
            {tr(bar.bad.length === 1 ? 'invalid row' : 'invalid rows')}
          </h3>
          {bar.bad.length > 0 && (
            <>
              <p className="warning">
                {tr('Invalid rows are excluded from downloads. Review before printing.')}
              </p>
              <Preview head={['Record', 'Value', 'Problem'].map(tr)} rows={bar.bad} />
            </>
          )}
          {bar.total > 0 && (
            <>
              <p className="fine">
                {tr('Labels per page')} ·{' '}
                {sheet(bar.labels, opts.paper)[2] * sheet(bar.labels, opts.paper)[3]} ·{' '}
                {tr('Print at actual size and test a scan.')}
              </p>
              <div className="barcodes">
                {bar.labels.slice(0, 6).map((b, i) => (
                  <img
                    key={i}
                    alt={b.value}
                    src={
                      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(b, +opts.scale))
                    }
                  />
                ))}
              </div>
              {downloads(
                <div className="export">
                  <strong>
                    {bar.labels.length} {tr('valid codes')}
                  </strong>
                  <DownloadButton name={spec.file} build={() => pdf(bar.labels, opts.paper)}>
                    {tr('Download PDF')}
                  </DownloadButton>
                  <DownloadButton
                    name="yepmix-barcodes.zip"
                    build={() =>
                      zip(
                        bar.labels.map((b, i) => [
                          'barcode-' + (i + 1) + '.svg',
                          new TextEncoder().encode(svg(b, +opts.scale)),
                        ]),
                      )
                    }
                  >
                    SVG ZIP
                  </DownloadButton>
                  <DownloadButton
                    name={bar.labels.length === 1 ? 'barcode.png' : 'yepmix-png.zip'}
                    build={async () => {
                      if (bar.labels.length === 1) return png(bar.labels[0], +opts.scale)
                      const files = []
                      for (const [i, l] of bar.labels.entries())
                        files.push([
                          'barcode-' + (i + 1) + '.png',
                          new Uint8Array(await (await png(l, +opts.scale)).arrayBuffer()),
                        ])
                      return zip(files)
                    }}
                  >
                    {bar.labels.length === 1 ? tr('Download PNG') : 'PNG ZIP'}
                  </DownloadButton>
                </div>,
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
