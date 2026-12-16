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
import {Checkout} from './Checkout'
import {checkoutTest} from './mode'
import { maxBytes } from './csv.ts'

const example =
  'OrderID,Store,Note\r\n00001,A,demo\r\n00002,B,demo\r\n00003,C,demo\r\n00004,D,demo\r\n00005,A,demo\r\n'
const number = (v: number) => v.toLocaleString('en-US')
const rowsText = (n: number) => number(n) + (n === 1 ? ' row' : ' rows')
const displayKey = (key: string) =>
  !key
    ? 'Empty value'
    : !key.trim()
      ? 'Whitespace (' + key.length + ')'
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
            {groups.length} {groups.length === 1 ? 'group' : 'groups'} · {rowsText(sheet.total)}
          </h3>
          <span>Largest group · {rowsText(Math.max(...groups.map((g) => g.count)))}</span>
        </div>
        <label className="search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search groups"
            aria-label="Search groups"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {groups.length === 1 && (
        <p>Only one group found. Try another column or continue with one file.</p>
      )}
      <div className="groups">
        <div className="groupRow">
          <span>Group</span>
          <span>File name</span>
          <span>Rows</span>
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
        {!filtered.length && <p>No matching groups. Try a different search.</p>}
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
  const [paidZip,setPaidZip]=useState<Blob>()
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
      setError('Choose a smaller file. The limit is 10 MiB.')
      return
    }
    setFile(next)
    setDemo(sample)
    onActive(true)
    setSep(delimiter)
    if (!delimiter && window.scrollY > 90) window.scrollTo(0, 0)
    setBusy('Reading CSV')
    const worker = new CsvWorker()
    engine.current = worker
    worker.onerror = () => {
      if (engine.current !== worker) return
      reset()
      setError('Could not process this file. Try again with a smaller CSV.')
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
      if(data.summary){
        setSummary(data.summary)
        if(checkoutTest&&!sample&&data.summary.groups.length>3){
          setBusy('Preparing ZIP')
          worker.postMessage({run:revision.current,paid:true})
        }
      }
      if(data.paidZip)setPaidZip(new Blob([data.paidZip],{type:'application/zip'}))
      if (data.zip) setUrl(URL.createObjectURL(new Blob([data.zip], { type: 'application/zip' })))
    }
    worker.postMessage({ run: revision.current, file: next, sep: delimiter })
  }
  function select(files: FileList | null) {
    if (!files?.length) return
    if (files.length !== 1) {
      setError('Choose one CSV at a time.')
      return
    }
    read(files[0])
  }
  function changeColumn(i: number) {
    clearExport()
    setColumn(i)
    setShowTable(i === -1)
    if (i < 0) return
    setBusy('Grouping rows')
    engine.current?.postMessage({ run: revision.current, column: i })
  }
  function prepare() {
    setBusy('Preparing ZIP')
    setError('')
    setProgress(0)
    engine.current?.postMessage({ run: revision.current })
  }

  const warnings = [
    sheet?.formula &&
      'Some cells could be formulas. Original values will be preserved. Do not open untrusted files in spreadsheet software.',
    summary?.blank && 'Empty and whitespace values form separate groups.',
    summary?.similar &&
      'Some groups differ only by spaces, capitalization or Unicode spelling. They will remain separate.',
  ].filter(Boolean)
  const paid = !demo && summary && summary.groups.length > 3
  const preparing = busy === 'Preparing ZIP'
  const errorBox = error && (
    <p className="alert" role="alert">
      <AlertTriangle size={18} />
      {error}
    </p>
  )
  return (
    <>
      <input
        hidden
        type="file"
        accept=".csv,.tsv,text/csv,text/tab-separated-values"
        aria-label="CSV file"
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
              <h2>{drag ? 'Drop to open your CSV' : 'Drop a CSV here'}</h2>
              <div className="actions">
                <button className="btn primary" onClick={choose}>
                  Choose CSV file
                </button>
                <button
                  className="link"
                  onClick={() => read(new File([example], 'sample-orders.csv'), true)}
                >
                  Try a sample
                </button>
                {checkoutTest&&<button className="link" onClick={()=>read(new File([example],'test-orders.csv'))}>Test a paid batch</button>}
              </div>
              <p className="limits">
                UTF-8 CSV with headers <i /> Up to 10 MiB <i /> 100,000 rows
              </p>
              {errorBox}
            </div>
            <div className="trust">
              <ShieldCheck size={16} />
              Your CSV never leaves your browser.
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
                {sheet && ' · ' + rowsText(sheet.total) + ' · ' + sheet.header.length + ' columns'}
              </span>
            </div>
            {demo && <b>Sample</b>}
            <button className="link" onClick={choose}>
              <RefreshCw size={15} />
              Replace file
            </button>
            <button aria-label="Start over" title="Start over" onClick={reset}>
              <X size={20} />
            </button>
          </div>
          {(sheet || error) && (
            <div className="controls">
              <label>
                Delimiter
                <select
                  disabled={preparing}
                  value={sep}
                  onChange={(e) => read(file, demo, e.target.value)}
                >
                  <option value="">Auto-detect</option>
                  <option value=",">Comma (,)</option>
                  <option value=";">Semicolon (;)</option>
                  <option value={'\t'}>Tab</option>
                </select>
              </label>
              {sheet && (
                <label>
                  Split by column
                  <select
                    disabled={preparing}
                    value={column}
                    onChange={(e) => changeColumn(Number(e.target.value))}
                  >
                    <option value={-1}>Choose a column</option>
                    {sheet.header.map((name, i) => (
                      <option value={i} key={i}>
                        {name}
                      </option>
                    ))}
                  </select>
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
                File preview · First {rowsText(sheet.rows.length)} <ChevronDown size={16} />
              </button>
              {showTable && <Table sheet={sheet} column={column} />}
              {sheet.blanks > 0 && (
                <p>
                  Skipped {number(sheet.blanks)} completely blank{' '}
                  {sheet.blanks === 1 ? 'line' : 'lines'}.
                </p>
              )}
              {demo && !summary && (
                <p className="hint">
                  <FlaskConical size={17} />
                  Select Store to try splitting these orders into four CSV files for free.
                </p>
              )}
            </>
          )}
          {errorBox}
          {sheet && summary && (
            <>
              <GroupList sheet={sheet} summary={summary} />
              <p>
                Group values appear in file names. Expand a group to check its first three rows.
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
                    />
                    I understand. Keep the original values.
                  </label>
                </div>
              )}
              {!busy&&paid&&checkoutTest&&paidZip&&<Checkout file={file} column={column} sep={sep} zip={paidZip} count={summary.groups.length} accepted={!warnings.length||accepted} onDownload={()=>setDownloaded(true)}/>}
              {!busy && !(checkoutTest&&paid) && (
                <div className="export">
                  {paid ? (
                    <>
                      <LockKeyhole size={21} />
                      <div>
                        <strong>Unlock {summary.groups.length} files · $3.99 per batch</strong>
                        <p>
                          Paid downloads are coming soon. Preview all groups or choose a column with
                          up to 3 groups for a free ZIP.
                        </p>
                      </div>
                    </>
                  ) : url ? (
                    <>
                      <div>
                        <strong>
                          <CheckCircle2 size={18} />{' '}
                          {downloaded ? 'Download started' : 'Your ZIP is ready'}
                        </strong>
                        <p>
                          {summary.groups.length} CSV{' '}
                          {summary.groups.length === 1 ? 'file' : 'files'} · {rowsText(sheet.total)}
                        </p>
                      </div>
                      <a
                        href={url}
                        download="yepmix-split.zip"
                        className="btn primary"
                        onClick={() => setDownloaded(true)}
                      >
                        <Download />
                        {downloaded ? 'Try download again' : 'Download ZIP'}
                      </a>
                    </>
                  ) : (
                    <>
                      <div>
                        <strong>{demo ? 'Free sample' : 'Free download'}</strong>
                        <p>
                          One ZIP with {summary.groups.length} CSV{' '}
                          {summary.groups.length === 1 ? 'file' : 'files'}
                        </p>
                      </div>
                      <button
                        className="btn primary"
                        onClick={prepare}
                        disabled={!!warnings.length && !accepted}
                      >
                        <FolderArchive />
                        {error ? 'Retry ZIP' : 'Prepare ZIP'}
                      </button>
                    </>
                  )}
                </div>
              )}
              {downloaded && (
                <p>
                  Check two files before sharing. In Excel, use From Text/CSV and set ID columns to
                  Text to keep leading zeros.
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
                  Cancel
                </button>
              </div>
            )}
          </div>
          <div className="workspaceFoot">
            <span>
              <ShieldCheck size={16} />
              Processed locally
            </span>
            <button onClick={reset}>Start over</button>
          </div>
        </div>
      )}
    </>
  )
}
