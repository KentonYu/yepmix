import { Dropdown } from './Dropdown'
import { requiresPayment } from './offers'
import { tr, errorText, locale, route } from './i18n'
import { useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FlaskConical,
  FolderArchive,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import CsvWorker from './worker.ts?worker&inline'
import type { Preview, Summary } from './worker'
import { Checkout } from './Checkout'
import { checkoutTest } from './mode'
import { maxBytes } from './csv.ts'

const example =
  'OrderID,Store,Note\r\n00001,A,demo\r\n00002,B,demo\r\n00003,C,demo\r\n00004,D,demo\r\n00005,A,demo\r\n'
const number = (v: number) => v.toLocaleString(locale)
const rowsText = (n: number) => number(n) + (n === 1 ? ' ' + tr('row') : ' ' + tr('rows'))
const displayKey = (key: string) =>
  !key
    ? tr('Empty value')
    : !key.trim()
      ? tr('Whitespace (') + key.length + ')'
      : key
          .slice(0, 201)
          .replace(/^\s+|\s+$/g, (spaces) => '·'.repeat(spaces.length))
          .slice(0, 200) + (key.length > 200 ? '…' : '')

function Table({
  sheet,
  rows = sheet.rows,
  column,
}: {
  sheet: Preview
  rows?: string[][]
  column: number
}) {
  return (
    <div className="tableWrap" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {sheet.header.map((name, i) => (
              <th key={i} className={column === i ? 'highlight' : ''}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, n) => (
            <tr key={n}>
              {r.map((v, i) => (
                <td key={i} className={column === i ? 'highlight' : ''}>
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function GroupList({ sheet, summary }: { sheet: Preview; summary: Summary }) {
  const [search, setSearch] = useState('')
  const { groups, column } = summary
  const filtered = groups.filter((g) =>
    [g.file, g.key, displayKey(g.key)].some((t) => t.toLowerCase().includes(search.toLowerCase())),
  )
  return (
    <>
      <div className="groupHeading">
        <div>
          <h3>
            {groups.length} {groups.length === 1 ? tr('group') : tr('groups')} ·{' '}
            {rowsText(sheet.total)}
          </h3>
          <span>
            {tr('Largest group ·')} {rowsText(Math.max(...groups.map((g) => g.count)))}
          </span>
        </div>
        <label className="search">
          <Search size={16} />
          <input
            type="search"
            placeholder={tr('Search groups')}
            aria-label={tr('Search groups')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {groups.length === 1 && (
        <p>{tr('Only one group found. Try another column or continue with one file.')}</p>
      )}
      <div className="groups">
        <div className="groupRow">
          <span>{tr('Group')}</span>
          <span>{tr('File name')}</span>
          <span>{tr('Rows')}</span>
        </div>
        {filtered.map((g) => (
          <details key={g.file}>
            <summary className="groupRow">
              <strong>{displayKey(g.key)}</strong>
              <span>{g.file}</span>
              <span>{number(g.count)}</span>
              <ChevronDown size={16} />
            </summary>
            <Table sheet={sheet} rows={g.sample} column={column} />
          </details>
        ))}
        {!filtered.length && <p>{tr('No matching groups. Try a different search.')}</p>}
      </div>
    </>
  )
}

export default function Splitter({ onActive }: { onActive: (active: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const engine = useRef<Worker | null>(null)
  const revision = useRef(0)
  const [file, setFile] = useState<File>()
  const [demo, setDemo] = useState(false)
  const [sheet, setSheet] = useState<Preview>()
  const [summary, setSummary] = useState<Summary>()
  const [column, setColumn] = useState(-1)
  const [sep, setSep] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [drag, setDrag] = useState(false)
  const [progress, setProgress] = useState(0)
  const [accepted, setAccepted] = useState(false)
  const [paidZip, setPaidZip] = useState<Blob>()
  const [url, setUrl] = useState('')
  const [downloaded, setDownloaded] = useState(false)
  const [showTable, setShowTable] = useState(true)
  const choose = () => input.current?.click()
  function clearExport() {
    revision.current++
    setPaidZip(undefined)
    setSummary(undefined)
    setAccepted(false)
    setDownloaded(false)
    setProgress(0)
    setError('')
    setBusy('')
    if (url) URL.revokeObjectURL(url)
    setUrl('')
  }
  function reset() {
    engine.current?.terminate()
    engine.current = null
    clearExport()
    setFile(undefined)
    setSheet(undefined)
    setColumn(-1)
    setSep('')
    setShowTable(true)
    setDemo(false)
    onActive(false)
  }
  function read(next: File, sample = false, delimiter = '') {
    reset()
    if (next.size > maxBytes) {
      setError(tr('Choose a smaller file. The limit is 10 MiB.'))
      return
    }
    setFile(next)
    setDemo(sample)
    onActive(true)
    setSep(delimiter)
    if (!delimiter && window.scrollY > 90) window.scrollTo(0, 0)
    setBusy(tr('Reading CSV'))
    const worker = new CsvWorker()
    engine.current = worker
    worker.onerror = () => {
      if (engine.current !== worker) return
      reset()
      setError(tr('Could not process this file. Try again with a smaller CSV.'))
    }
    worker.onmessage = ({ data }) => {
      if (data.run !== revision.current) return
      if (data.progress != null) {
        setProgress(data.progress)
        return
      }
      setBusy('')
      if (data.error) setError(data.error)
      if (data.preview) {
        setSheet(data.preview)
        setSep(data.preview.sep)
      }
      if (data.summary) {
        setSummary(data.summary)
        if (checkoutTest && requiresPayment('csv', data.summary.groups.length, sample)) {
          setBusy(tr('Preparing ZIP'))
          worker.postMessage({ run: revision.current, paid: true })
        }
      }
      if (data.paidZip) setPaidZip(new Blob([data.paidZip], { type: 'application/zip' }))
      if (data.zip) setUrl(URL.createObjectURL(new Blob([data.zip], { type: 'application/zip' })))
    }
    worker.postMessage({ run: revision.current, file: next, sep: delimiter })
  }
  function select(files: FileList | null) {
    if (!files?.length) return
    if (files.length !== 1) {
      setError(tr('Choose one CSV at a time.'))
      return
    }
    read(files[0])
  }
  function changeColumn(i: number) {
    clearExport()
    setColumn(i)
    setShowTable(i === -1)
    if (i < 0) return
    setBusy(tr('Grouping rows'))
    engine.current?.postMessage({ run: revision.current, column: i })
  }
  function prepare() {
    setBusy(tr('Preparing ZIP'))
    setError('')
    setProgress(0)
    engine.current?.postMessage({ run: revision.current })
  }

  const warnings = [
    sheet?.formula &&
      tr(
        'Some cells could be formulas. Original values will be preserved. Do not open untrusted files in spreadsheet software.',
      ),
    summary?.blank && tr('Empty and whitespace values form separate groups.'),
    summary?.similar &&
      tr(
        'Some groups differ only by spaces, capitalization or Unicode spelling. They will remain separate.',
      ),
  ].filter(Boolean)
  const paid = summary && requiresPayment('csv', summary.groups.length, demo)
  const preparing = busy === tr('Preparing ZIP')
  const errorBox = error && (
    <p className="alert" role="alert">
      <AlertTriangle size={18} />
      {errorText(error)}
    </p>
  )
  return (
    <>
      <input
        hidden
        type="file"
        accept=".csv,.tsv,text/csv,text/tab-separated-values"
        aria-label={tr('CSV file')}
        ref={input}
        onChange={(e) => {
          select(e.target.files)
          e.target.value = ''
        }}
      />
      {!file ? (
        <>
          <div className="panel">
            <div
              className={'drop' + (drag ? ' dragging' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={(e) => {
                if (
                  !(e.relatedTarget instanceof Node) ||
                  !e.currentTarget.contains(e.relatedTarget)
                )
                  setDrag(false)
              }}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                select(e.dataTransfer.files)
              }}
              onClick={(e) => {
                if (!(e.target as HTMLElement).closest('button')) choose()
              }}
            >
              <FileSpreadsheet size={42} />
              <h2>{drag ? tr('Drop to open your CSV') : tr('Drop a CSV here')}</h2>
              <div className="actions">
                <button className="btn primary" onClick={choose}>
                  {' '}
                  {tr('Choose CSV file')}{' '}
                </button>
                <button
                  className="link"
                  onClick={() => read(new File([example], 'sample-orders.csv'), true)}
                >
                  {' '}
                  {tr('Try a sample')}{' '}
                </button>
                {checkoutTest && (
                  <button
                    className="link"
                    onClick={() => read(new File([example], 'test-orders.csv'))}
                  >
                    {tr('Test a paid batch')}
                  </button>
                )}
              </div>
              <p className="limits">
                {' '}
                {tr('UTF-8 CSV with headers')} <i /> {tr('Up to 10 MiB')} <i />{' '}
                {tr('100,000 rows')}{' '}
              </p>
              {errorBox}
            </div>
            <div className="trust">
              <ShieldCheck size={16} /> {tr('Your CSV never leaves your browser.')}{' '}
            </div>
          </div>
        </>
      ) : (
        <div className="panel workspace">
          <div className="fileRow">
            <FileSpreadsheet className="fileIcon" />
            <div>
              <h3>{file.name}</h3>
              <span>
                {file.size < 1024 ? file.size + ' B' : number(Math.ceil(file.size / 1024)) + ' KB'}
                {sheet &&
                  ' · ' + rowsText(sheet.total) + ' · ' + sheet.header.length + ' ' + tr('columns')}
              </span>
            </div>
            {demo && <b>{tr('Sample')}</b>}
            <button className="link" onClick={choose}>
              <RefreshCw size={15} /> {tr('Replace file')}{' '}
            </button>
            <button aria-label={tr('Start over')} title={tr('Start over')} onClick={reset}>
              <X size={20} />
            </button>
          </div>
          {(sheet || error) && (
            <div className="controls">
              <label>
                {' '}
                {tr('Delimiter')}{' '}
                <Dropdown
                  label={tr('Delimiter')}
                  disabled={preparing}
                  value={sep}
                  onChange={(v) => read(file, demo, v)}
                  options={[
                    { value: '', label: tr('Auto-detect') },
                    { value: ',', label: tr('Comma (,)') },
                    { value: ';', label: tr('Semicolon (;)') },
                    { value: '\t', label: tr('Tab') },
                  ]}
                />
              </label>
              {sheet && (
                <label>
                  {' '}
                  {tr('Split by column')}{' '}
                  <Dropdown
                    label={tr('Split by column')}
                    disabled={preparing}
                    value={String(column)}
                    onChange={(v) => changeColumn(Number(v))}
                    options={[
                      { value: '-1', label: tr('Choose a column') },
                      ...sheet.header.map((label, i) => ({ value: String(i), label })),
                    ]}
                  />
                </label>
              )}
            </div>
          )}
          {sheet && (
            <>
              <button
                className="previewToggle"
                aria-expanded={showTable}
                onClick={() => setShowTable(!showTable)}
              >
                {' '}
                {tr('File preview · First')} {rowsText(sheet.rows.length)} <ChevronDown size={16} />
              </button>
              {showTable && <Table sheet={sheet} column={column} />}
              {sheet.blanks > 0 && (
                <p>
                  {' '}
                  {tr('Skipped')} {number(sheet.blanks)} {tr('completely blank')}{' '}
                  {sheet.blanks === 1 ? tr('line') : tr('lines')}.
                </p>
              )}
              {demo && !summary && (
                <p className="hint">
                  <FlaskConical size={17} />{' '}
                  {tr(
                    'Select Store to try splitting these orders into four CSV files for free.',
                  )}{' '}
                </p>
              )}
            </>
          )}
          {errorBox}
          {sheet && summary && (
            <>
              <GroupList sheet={sheet} summary={summary} />
              <p>
                {' '}
                {tr(
                  'Group values appear in file names. Expand a group to check its first three rows.',
                )}{' '}
              </p>
              {warnings.length > 0 && (
                <div className="warning">
                  {warnings.map((msg, i) => (
                    <p key={i}>{msg}</p>
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={accepted}
                      disabled={!!url || preparing}
                      onChange={(e) => setAccepted(e.target.checked)}
                    />{' '}
                    {tr('I understand. Keep the original values.')}{' '}
                  </label>
                </div>
              )}
              {!busy && paid && checkoutTest && paidZip && (
                <Checkout
                  key={revision.current}
                  file={file}
                  column={column}
                  sep={sep}
                  zip={paidZip}
                  count={summary.groups.length}
                  accepted={!warnings.length || accepted}
                  onDownload={() => setDownloaded(true)}
                />
              )}
              {!busy && !(checkoutTest && paid) && (
                <div className="export">
                  {paid ? (
                    <>
                      <LockKeyhole size={21} />
                      <div>
                        <strong>
                          {tr('Preview only')} · {summary.groups.length} {tr('groups')}
                        </strong>
                        <p>
                          {' '}
                          {tr(
                            'Paid downloads are coming soon. Preview all groups or choose a column with up to 3 groups for a free ZIP.',
                          )}{' '}
                          <a className="link" href={route('/pricing')}>
                            {tr('Pricing')} →
                          </a>
                        </p>
                      </div>
                    </>
                  ) : url ? (
                    <>
                      <div>
                        <strong>
                          <CheckCircle2 size={18} />{' '}
                          {downloaded ? tr('Download started') : tr('Your ZIP is ready')}
                        </strong>
                        <p>
                          {summary.groups.length} CSV{' '}
                          {summary.groups.length === 1 ? tr('file') : tr('files')} ·{' '}
                          {rowsText(sheet.total)}
                        </p>
                      </div>
                      <a
                        href={url}
                        download="yepmix-split.zip"
                        className="btn primary"
                        onClick={() => setDownloaded(true)}
                      >
                        <Download />
                        {downloaded ? tr('Try download again') : tr('Download ZIP')}
                      </a>
                    </>
                  ) : (
                    <>
                      <div>
                        <strong>{demo ? tr('Free sample') : tr('Free download')}</strong>
                        <p>
                          {' '}
                          {tr('One ZIP with')} {summary.groups.length} CSV{' '}
                          {summary.groups.length === 1 ? tr('file') : tr('files')}
                        </p>
                      </div>
                      <button
                        className="btn primary"
                        onClick={prepare}
                        disabled={!!warnings.length && !accepted}
                      >
                        <FolderArchive />
                        {error ? tr('Retry ZIP') : tr('Prepare ZIP')}
                      </button>
                    </>
                  )}
                </div>
              )}
              {downloaded && (
                <p>
                  {' '}
                  {tr(
                    'Check two files before sharing. In Excel, use From Text/CSV and set ID columns to Text to keep leading zeros.',
                  )}{' '}
                </p>
              )}
            </>
          )}
          <div role="status">
            {busy && (
              <div className="busy">
                <LoaderCircle size={18} />
                {busy}
                {preparing && ' · ' + progress + '%'}
                <button
                  className="link"
                  onClick={() => {
                    if (preparing) read(file, demo, sep)
                    else reset()
                  }}
                >
                  {' '}
                  {tr('Cancel')}{' '}
                </button>
              </div>
            )}
          </div>
          <div className="workspaceFoot">
            <span>
              <ShieldCheck size={16} /> {tr('Processed locally')}{' '}
            </span>
            <button onClick={reset}>{tr('Start over')}</button>
          </div>
        </div>
      )}
    </>
  )
}
