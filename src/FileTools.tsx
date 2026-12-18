import { toolAlert } from './usage'
import { useResultAccess } from './ResultAccess'
import { useMemo as useSource } from 'react'
import { save } from './download'
import { Dropdown } from './Dropdown'
import { tr, errorText, locale } from './i18n'
import { useEffect, useRef, useState } from 'react'
import { ArrowUp, ArrowDown, Download, FileSpreadsheet, ShieldCheck, X } from 'lucide-react'
import TableWorker from './table-worker.ts?worker'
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

  const [ok, setOk] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const worker = useRef<Worker | null>(null)
  const active = !!files.length || demo
  useEffect(() => () => worker.current?.terminate(), [])

  const source = useSource(
    () => (output && !demo ? new Blob(files) : undefined),
    [files, output, demo],
  )
  const access = useResultAccess(
    source,
    demo,
    JSON.stringify(['quick', files.map((f) => f.size), key]),
  )
  function clearOutput() {
    setError('')
    setOk(false)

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
        setError(tr('Processing stopped. Try smaller files.'))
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
      setError(excel ? tr('Choose two workbooks only.') : tr('Choose up to 20 CSV files.'))
      return
    }
    if (next.reduce((n, f) => n + f.size, 0) > maxBytes) {
      setError(tr('Choose files totaling 10 MiB or less.'))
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
            <h2>{excel ? tr('Drop two Excel files here') : tr('Drop your CSV files here')}</h2>
            <div className="actions">
              <button className="btn primary" onClick={pick}>
                {excel ? tr('Choose Excel files') : tr('Choose CSV files')}
              </button>
              <button className="link" onClick={() => start([], true)}>
                {' '}
                {tr('Try a sample')}{' '}
              </button>
            </div>
            <p className="limits">
              {excel ? tr('Two .xlsx files · First sheet only') : tr('2–20 UTF-8 CSV files')}{' '}
              {tr('· 10 MiB total')}{' '}
            </p>
            {error && (
              <p ref={toolAlert} role="alert" className="alert">
                {errorText(error)}
              </p>
            )}
          </div>
          <div className="trust">
            <ShieldCheck size={16} /> {tr('Your files never leave your browser.')}{' '}
          </div>
        </div>
      ) : (
        <div className="workspace">
          <div className="rowTop">
            <h2>{demo ? tr('Sample files') : excel ? tr('Workbooks') : tr('File order')}</h2>
            <button className="link" onClick={() => start([])}>
              {' '}
              {tr('Start over')}{' '}
            </button>
          </div>
          {!demo && (
            <>
              {files.map((file, i) => (
                <div key={i} className="fileRow">
                  <span>{excel ? [tr('Original'), tr('Updated')][i] : i + 1}</span>
                  <strong>{file.name}</strong>
                  <button
                    aria-label={tr('Move file') + ' ' + (i + 1) + (locale === 'en' ? ' up' : ' ↑')}
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp size={18} />
                  </button>
                  <button
                    aria-label={
                      tr('Move file') + ' ' + (i + 1) + (locale === 'en' ? ' down' : ' ↓')
                    }
                    disabled={i === files.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown size={18} />
                  </button>
                  <button
                    aria-label={tr('Remove file') + ' ' + (i + 1)}
                    onClick={() => start(files.filter((_, j) => j !== i))}
                  >
                    <X size={18} />
                  </button>
                </div>
              ))}
              {files.length < (excel ? 2 : 20) && (
                <button className="link add" onClick={pick}>
                  {excel ? tr('Choose updated workbook') : tr('+ Add CSV files')}
                </button>
              )}
            </>
          )}
          {demo && (
            <p className="hint">
              {excel
                ? tr('Choose SKU to compare the original and updated inventory.')
                : tr(
                    'January.csv and February.csv each contributed 2 orders. Columns were matched by name.',
                  )}
            </p>
          )}
          {!!keys.length && (
            <label className="key">
              {' '}
              {tr('Match rows by')}{' '}
              <Dropdown
                label={tr('Match rows by')}
                disabled={busy}
                value={key}
                onChange={(v) => {
                  clearOutput()
                  setKey(v)
                  if (v) {
                    setBusy(true)
                    worker.current?.postMessage({ key: v })
                  }
                }}
                options={[
                  { value: '', label: tr('Choose a unique ID column') },
                  ...keys.map((k) => ({ value: k, label: k })),
                ]}
              />
            </label>
          )}
          {busy && (
            <div className="busy" role="status">
              {' '}
              {tr('Processing…')}{' '}
              <button className="link" onClick={() => start([])}>
                {' '}
                {tr('Cancel')}{' '}
              </button>
            </div>
          )}
          {error && (
            <p ref={toolAlert} role="alert" className="alert">
              {errorText(error)}
            </p>
          )}
          {output &&
            (access.gate(
              <p>
                {tr('Limited preview')} · {files.length} {tr('Files')}
              </p>,
            ) || (
              <>
                {output.counts && (
                  <div className="counts">
                    {Object.entries(output.counts).map(([k, v]) => (
                      <span key={k}>
                        <b>{v}</b> {tr(k[0].toUpperCase() + k.slice(1))}
                      </span>
                    ))}
                  </div>
                )}
                <p>
                  {output.total === 0
                    ? tr('No differences found.')
                    : output.total.toLocaleString(locale) +
                      ' ' +
                      (excel
                        ? output.total === 1
                          ? tr('report row')
                          : tr('report rows')
                        : tr('merged rows')) +
                      (output.total > 10 ? ' ' + tr('· First 10 shown') : '')}
                </p>
                {excel && output.total > 0 && (
                  <p className="diffHint">
                    {' '}
                    {tr('Matched by')} {key}.{' '}
                    {tr('The report shows one row per changed cell, added ID or removed ID.')}
                  </p>
                )}
                {!!output.total && (
                  <div className={excel ? 'tableWrap diffTable' : 'tableWrap'} tabIndex={0}>
                    <table>
                      <thead>
                        <tr>
                          {output.header.map((h) => (
                            <th key={h}>{excel ? tr(h) : h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {output.rows.map((r, i) => (
                          <tr key={i}>
                            {r.map((value, j) => (
                              <td
                                key={j}
                                data-label={excel ? tr(output.header[j]) : output.header[j]}
                                className={excel && j === 0 ? r[0].toLowerCase() : undefined}
                              >
                                {excel && j === 0 ? tr(value) : value.slice(0, 180)}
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
                    {' '}
                    {tr('Some values may be formulas. Only open trusted files in Excel.')}{' '}
                    <label>
                      <input
                        type="checkbox"
                        checked={ok}
                        onChange={(e) => setOk(e.target.checked)}
                      />{' '}
                      {tr('I understand. Keep original values.')}{' '}
                    </label>
                  </div>
                )}
                <div className="export">
                  <span>{tr('UTF-8 CSV · One header row')}</span>
                  {!output.formula || ok ? (
                    <button
                      className="btn primary"
                      onClick={() =>
                        save(
                          excel ? 'yepmix-differences.csv' : 'yepmix-merged.csv',
                          output.blob,
                          undefined,
                          {
                            sample: demo,
                            file: new Blob(files),
                            sep: JSON.stringify(['quick', files.map((f) => f.size), key]),
                          },
                        )
                      }
                    >
                      <Download />
                      {excel ? tr('Download report') : tr('Download CSV')}
                    </button>
                  ) : (
                    <button disabled className="btn primary">
                      {' '}
                      {tr('Download CSV')}{' '}
                    </button>
                  )}
                </div>
              </>
            ))}
        </div>
      )}
    </>
  )
}
