import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowDown, Download, FileSpreadsheet, ShieldCheck, X } from 'lucide-react'
import TableWorker from './table-worker.ts?worker&inline'
import type { DataTable } from './tables'
import { maxBytes } from './csv'

type Output = DataTable & {
  total: number
  blob: Blob
  formula: boolean
  counts?: Record<string, number>
}
export function FileTools({
  excel,
  onActive,
}: {
  excel: boolean
  onActive: (value: boolean) => void
}) {
  const [files, setFiles] = useState<File[]>([])
  const [demo, setDemo] = useState(false)
  const [keys, setKeys] = useState<string[]>([])
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [output, setOutput] = useState<Output>()
  const [url, setUrl] = useState('')
  const [ok, setOk] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const worker = useRef<Worker | null>(null)
  const active = !!files.length || demo
  useEffect(() => () => worker.current?.terminate(), [])
  useEffect(() => {
    if (!output) return
    const link = URL.createObjectURL(output.blob)
    setUrl(link)
    return () => URL.revokeObjectURL(link)
  }, [output])
  function clearOutput() {
    setError('')
    setOk(false)
    setUrl('')
    setOutput(undefined)
  }
  function start(list: File[], sample = false) {
    worker.current?.terminate()
    worker.current = null
    clearOutput()
    setFiles(list)
    setDemo(sample)
    setKeys([])
    setKey('')
    setBusy(false)
    onActive(!!list.length || sample)
    if (!sample && list.length < 2) return
    const w = new TableWorker()
    worker.current = w
    setBusy(true)
    w.onerror = () => {
      if (worker.current === w) {
        setError('Processing stopped. Try smaller files.')
        setBusy(false)
      }
    }
    w.onmessage = ({ data }) => {
      if (w !== worker.current) return
      setBusy(false)
      if (data.keys) setKeys(data.keys)
      if (data.error) setError(data.error)
      if (data.output) setOutput(data.output)
    }
    w.postMessage({ files: list, demo: sample, excel })
  }
  function add(selection: FileList | null) {
    if (!selection?.length) return
    const next = [...files, ...Array.from(selection)]
    if (next.length > (excel ? 2 : 20)) {
      setError(excel ? 'Choose two workbooks only.' : 'Choose up to 20 CSV files.')
      return
    }
    if (next.reduce((n, f) => n + f.size, 0) > maxBytes) {
      setError('Choose files totaling 10 MiB or less.')
      return
    }
    start(next)
  }
  function move(i: number, j: number) {
    const next = [...files]
    next.splice(j, 0, next.splice(i, 1)[0])
    start(next)
  }
  const pick = () => input.current?.click()
  const noun = excel ? 'Excel' : 'CSV'
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={excel ? '.xlsx' : '.csv,.tsv'}
        onChange={(e) => {
          add(e.target.files)
          e.target.value = ''
        }}
      />
      {!active ? (
        <div className="panel">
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
              add(e.dataTransfer.files)
            }}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest('button')) pick()
            }}
          >
            <FileSpreadsheet size={42} />
            <h2>Drop {excel ? 'two Excel' : 'your CSV'} files here</h2>
            <div className="actions">
              <button className="btn primary" onClick={pick}>
                Choose {noun} files
              </button>
              <button className="link" onClick={() => start([], true)}>
                Try a sample
              </button>
            </div>
            <p className="limits">
              {excel ? 'Two .xlsx files · First sheet only' : '2–20 UTF-8 CSV files'} · 10 MiB total
            </p>
            {error && (
              <p role="alert" className="alert">
                {error}
              </p>
            )}
          </div>
          <div className="trust">
            <ShieldCheck size={16} />
            Your files never leave your browser.
          </div>
        </div>
      ) : (
        <div className="workspace">
          <div className="rowTop">
            <h2>{demo ? 'Sample files' : excel ? 'Workbooks' : 'File order'}</h2>
            <button className="link" onClick={() => start([])}>
              Start over
            </button>
          </div>
          {!demo && (
            <>
              {files.map((file, i) => (
                <div key={i} className="fileRow">
                  <span>{excel ? ['Original', 'Updated'][i] : i + 1}</span>
                  <strong>{file.name}</strong>
                  <button
                    aria-label={'Move file ' + (i + 1) + ' up'}
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp size={18} />
                  </button>
                  <button
                    aria-label={'Move file ' + (i + 1) + ' down'}
                    disabled={i === files.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown size={18} />
                  </button>
                  <button
                    aria-label={'Remove file ' + (i + 1)}
                    onClick={() => start(files.filter((_, j) => j !== i))}
                  >
                    <X size={18} />
                  </button>
                </div>
              ))}
              {files.length < (excel ? 2 : 20) && (
                <button className="link add" onClick={pick}>
                  {excel ? 'Choose updated workbook' : '+ Add CSV files'}
                </button>
              )}
            </>
          )}
          {demo && (
            <p className="hint">
              {excel
                ? 'Choose SKU to compare the original and updated inventory.'
                : 'January.csv and February.csv each contributed 2 orders. Columns were matched by name.'}
            </p>
          )}
          {!!keys.length && (
            <label className="key">
              Match rows by
              <select
                disabled={busy}
                value={key}
                onChange={(e) => {
                  clearOutput()
                  setKey(e.target.value)
                  if (e.target.value) {
                    setBusy(true)
                    worker.current?.postMessage({ key: e.target.value })
                  }
                }}
              >
                <option value="">Choose a unique ID column</option>
                {keys.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
          )}
          {busy && (
            <div className="busy" role="status">
              Processing…
              <button className="link" onClick={() => start([])}>
                Cancel
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
          {output && (
            <>
              {output.counts && (
                <div className="counts">
                  {Object.entries(output.counts).map(([k, v]) => (
                    <span key={k}>
                      <b>{v}</b> {k}
                    </span>
                  ))}
                </div>
              )}
              <p>
                {output.total === 0
                  ? 'No differences found.'
                  : output.total.toLocaleString('en-US') +
                    ' ' +
                    (excel ? (output.total === 1 ? 'report row' : 'report rows') : 'merged rows') +
                    (output.total > 10 ? ' · First 10 shown' : '')}
              </p>
              {excel && output.total > 0 && (
                <p className="diffHint">
                  Matched by {key}. The report shows one row per changed cell, added ID or removed
                  ID.
                </p>
              )}
              {!!output.total && (
                <div className={excel ? 'tableWrap diffTable' : 'tableWrap'} tabIndex={0}>
                  <table>
                    <thead>
                      <tr>
                        {output.header.map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {output.rows.map((r, i) => (
                        <tr key={i}>
                          {r.map((value, j) => (
                            <td
                              key={j}
                              data-label={output.header[j]}
                              className={excel && j === 0 ? r[0].toLowerCase() : undefined}
                            >
                              {value.slice(0, 180)}
                              {value.length > 180 ? '…' : ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {output.formula && (
                <div className="warning">
                  Some values may be formulas. Only open trusted files in Excel.
                  <label>
                    <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
                    I understand. Keep original values.
                  </label>
                </div>
              )}
              <div className="export">
                <span>UTF-8 CSV · One header row</span>
                {url && (!output.formula || ok) ? (
                  <a
                    className="btn primary"
                    download={excel ? 'yepmix-differences.csv' : 'yepmix-merged.csv'}
                    href={url}
                  >
                    <Download />
                    Download {excel ? 'report' : 'CSV'}
                  </a>
                ) : (
                  <button disabled className="btn primary">
                    Download CSV
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
