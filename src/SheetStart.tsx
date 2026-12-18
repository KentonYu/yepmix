import { toolAlert } from './usage'
import { useRef, useState } from 'react'
import { CloudUpload, Download, FileSpreadsheet, ShieldCheck } from 'lucide-react'
import { readFiles } from './readFiles.js'
import { csv } from './data.js'
import { save } from './download'
import { tr, errorText } from './i18n'
import type { Sheet } from './mailMerge'
type Source = { file?: File; sheets: Sheet[] }
const errorOf = (e: unknown) =>
  errorText(e instanceof Error ? e.message : 'Download failed. Try again.')
export type EditorProps = { source: Source; close: () => void }
export function SheetStart({
  isoDates = false,
  onActive,
  Editor,
  sample,
  filename,
  prompt,
  limit,
  children,
}: {
  isoDates?: boolean
  onActive: (active: boolean) => void
  Editor: React.ComponentType<EditorProps>
  sample: Sheet
  filename: string
  prompt: string
  limit: string
  children: React.ReactNode
}) {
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
      const books = (await readFiles([file], isoDates)) as { sheets: (Sheet & { error?: string })[] }[]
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
          <h2>{tr(prompt)}</h2>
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
                onActive(true)
              }}
            >
              {tr('Try a sample')}
            </button>
          </div>
          <div className="limits">
            CSV · XLSX · 10 MB
            <br />
            {tr(limit)}
          </div>
        </div>
        <div className="mailRow">
          <span className="trust">
            <ShieldCheck size={16} />
            {tr('Processed locally')}
          </span>
          <button
            className="link"
            onClick={() => save(filename, csv(sample), 'text/csv', { sample: true })}
          >
            <Download size={15} />
            {tr('Download template')}
          </button>
        </div>
        {error && (
          <p ref={toolAlert} role="alert" className="redError">
            {error}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}
