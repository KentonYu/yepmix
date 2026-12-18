import { toolAlert } from './usage'
import './studio.css'
import { useResultAccess, sourceFiles } from './ResultAccess'
import { checkoutTest } from './mode'
import { labelResult } from './download'
import ScriptAction from './ScriptAction.jsx'
import Transfer from './Transfer.jsx'
import Collections from './Collections.jsx'
import Changes from './Changes.jsx'
import ImportColumns, { ImportSummary } from './ImportColumns.jsx'
import CsvDiff from './CsvDiff.jsx'
import TextColumns from './TextColumns.jsx'
import ColumnStats from './ColumnStats.jsx'
import { ContactForm, RowOptions } from './ExportControls.jsx'
import { guessContacts, mappingError } from './contactCards.js'
import { exportWindow } from './exportWindow.js'
import { RecordForm, PasteRecords, PasteRange, SelectionTools, MergeRecords } from './Records.jsx'
import { useGridKeys } from './gridKeys.js'
import { PanelRightOpen, ClipboardPaste } from 'lucide-react'
import ManageColumns, { ColumnNote, Resize, CellEditor } from './ManageColumns.jsx'
import { visible, asBoolean, linkFor } from './columnTypes.js'
import { KeyRound, ExternalLink } from 'lucide-react'
import ConvertValues from './ConvertValues.jsx'
import UpdateFile, { UpdateLog } from './UpdateFile.jsx'
import Filters from './Filters.jsx'
import BulkEdit from './BulkEdit.jsx'
import CrossMatch from './CrossMatch.jsx'
import DuplicateReview, { MergeLog } from './DuplicateReview.jsx'
import { textParts, examples, separators as splitChars } from './textParts.js'
import { PartList } from './PartList'
import { useState, useRef, useEffect, useContext, useImperativeHandle } from 'react'
import {
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
  FileUp,
  Download,
  ArrowRight,
  Check,
  Undo2,
  Redo2,
  Search,
  X,
  Plus,
} from 'lucide-react'
import { tr, errorText } from './i18n'
import { Select, Field, Toggle, Patch } from './StudioFields'
import { Validation, Reports, defaultRule } from './Validation.jsx'
import { Checkout, VerifyExport } from './Checkout'
import { requiresPayment } from './offers'
import { save } from './data.js'

const methods = [
  'Rows per file',
  'File count',
  'File size',
  'Split by column',
  'Lines per file',
  'No split',
]
const operations = [
  'Transform',
  'Filter',
  'Bulk edit',
  'Run JavaScript',
  'Convert values',
  'Data validation',
  'Sort',
  'Find and replace',
  'Duplicates',
  'Split into columns',
  'Split into rows',
  'Extract text',
  'Extract data',
  'Join columns',
  'Group and count',
  'Add column',
  'Rename column',
  'Move left',
  'Move right',
  'Remove column',
  'Add row',
]
const functions = [
  'Trim spaces',
  'Lowercase',
  'Uppercase',
  'Title case',
  'Company name',
  'Domain',
  'Phone numbers',
  'Extract emails',
  'Extract links',
  'Name from email',
  'Characters',
  'Words',
  'Timestamp to ISO',
  'Validate email',
  'Validate number',
  'Validate date',
  'Required',
]
const separators = { ',': ',  CSV', ';': ';', '\t': 'Tab', '|': '|', ':': ':' }
const sampleCSV =
  'ID,Company,Contact,City,Total\n001,Acme Inc.,+1 202-555-0143,Boston,42\n002,Nori Ltd.,+44 20 7946 0018,London,59\n003,Acme Inc.,,Boston,21\n004,Luna GmbH,+49 30 123456,Berlin,75\n005,Sora LLC,,Boston,30'
function demo(slug) {
  if (slug === 'json-to-csv')
    return [
      new File(
        [
          '[{"id":"001","user":{"name":"Mina","city":"London"}},{"id":"002","user":{"name":"Leo","city":"Paris"}}]',
        ],
        'data.json',
      ),
    ]
  const files = [new File([sampleCSV], 'orders.csv')]
  if (slug === 'csv-diff')
    files.push(new File([sampleCSV.replace('42', '44').replace('005', '006')], 'updated.csv'))
  return files
}
function Import({ slug, load: send }) {
  const diff = slug === 'csv-diff',
    json = slug === 'json-to-csv'
  const [opts, set] = useState({
    headers: 1,
    skip: 0,
    delimiter: '',
    encoding: 'utf-8',
    path: '',
    json,
  })
  const [paste, write] = useState(''),
    [second, change] = useState(''),
    [mode, switchMode] = useState(false),
    [drag, hover] = useState(false)
  const input = useRef(null)
  const [left, choose] = useState([])
  const field = { state: opts, set }
  const file = (s, name) => new File([s], name + (json ? '.json' : '.csv'))
  function read(list) {
    if (!list.length) return
    if (diff && list.length === 1 && !left.length) {
      choose(list)
      return
    }
    load(diff && list.length === 1 ? [...left, ...list] : list)
  }
  const open = () => input.current.click()
  return (
    <div className="stStart">
      <div className="stImport">
        <div className="stTabs">
          <button aria-pressed={!mode} onClick={() => switchMode(false)}>
            {tr('File')}
          </button>
          <button aria-pressed={mode} onClick={() => switchMode(true)}>
            {tr('Paste data')}
          </button>
        </div>
        {mode ? (
          <div className="stPaste">
            <textarea
              value={paste}
              aria-label={tr('Paste data')}
              placeholder={json ? '[{"id":"001"}]' : 'ID,Company,City\n001,Acme,Boston'}
              onChange={(e) => write(e.target.value)}
            />
            {diff && (
              <textarea
                value={second}
                aria-label={tr('Updated')}
                placeholder={tr('Updated')}
                onChange={(e) => change(e.target.value)}
              />
            )}
            <button
              className="btn"
              disabled={!paste.trim() || (diff && !second.trim())}
              onClick={() =>
                load([file(paste, 'data'), ...(diff ? [file(second, 'updated')] : [])])
              }
            >
              {tr('Import')}
              <ArrowRight size={16} />
            </button>
          </div>
        ) : (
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
              read([...e.dataTransfer.files])
            }}
            onClick={open}
          >
            <input
              ref={input}
              type="file"
              hidden
              multiple
              accept=".csv,.tsv,.txt,.xlsx,.xls,.xlsb,.xlsm,.ods,.json,.ndjson,.jsonl,.parquet"
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                read([...e.target.files])
                e.target.value = ''
              }}
            />
            <FileUp size={36} />
            <h2>{tr(diff ? (left.length ? 'Updated' : 'Original') : 'Drop files here')}</h2>
            {left.length > 0 && (
              <button
                className="stBtn"
                onClick={(e) => {
                  e.stopPropagation()
                  choose([])
                }}
              >
                {left[0].name}
                <X size={15} />
              </button>
            )}
            <button className="btn">{tr('Choose files')}</button>
            <small>CSV · TSV · TXT · XLSX · XLS · XLSB · XLSM · ODS · JSON · JSONL · Parquet</small>
          </div>
        )}
        <button className="stLink" onClick={() => load(demo(slug), true)}>
          {tr('Try a sample')} <ArrowRight size={15} />
        </button>
      </div>
      <div className="stBox">
        <h2>{tr('Import settings')}</h2>
        {slug === 'csv-editor' && (
          <Toggle
            label="Review columns before import"
            on={opts.reviewColumns}
            set={(reviewColumns) => set({ ...opts, reviewColumns })}
          />
        )}
        <div className="stGrid">
          <Patch
            {...field}
            prop="encoding"
            label="Encoding"
            items={['utf-8', 'utf-16le', 'utf-16be', 'windows-1252', 'shift_jis', 'gb18030']}
            raw
          />
          <Patch
            {...field}
            prop="delimiter"
            label="Delimiter"
            labels={{ '': 'Auto', ...separators, custom: 'Custom' }}
          />
          {opts.delimiter === 'custom' && (
            <Patch {...field} prop="custom" label="Custom" maxLength={1} />
          )}
          <Patch {...field} prop="headers" label="Header rows" type="number" min={0} max={100} />
          <Patch {...field} prop="skip" label="Skip rows" type="number" min={0} />
          <Patch {...field} prop="path" label="JSON path" placeholder="data.items" />
        </div>
        <p>
          {tr(
            diff
              ? 'Choose original, then updated.'
              : slug === 'csv-editor'
                ? 'Choose multiple files to stack or match rows. Choose two to update records by ID.'
                : 'Multiple files are stacked by header.',
          )}
        </p>
        <small>
          {tr('20 MiB · 20 files')} · {tr('Use up to 100,000 rows and 2 million cells.')}
        </small>
      </div>
    </div>
  )
  function load(files, sample = false) {
    send(
      files,
      sample,
      sample
        ? { json, reviewColumns: opts.reviewColumns }
        : { ...opts, delimiter: opts.delimiter === 'custom' ? opts.custom || '"' : opts.delimiter },
    )
  }
}

function TextOptions({ data, action, set }) {
  const { op, col, limit, keep } = action
  const width = Number(limit)
  const fixed = op === 'Split into columns' && Number.isInteger(width) && width >= 1 && width <= 100
  const options = fixed ? Array.from({ length: width }, (_, i) => i + 1) : []
  const chosen = keep ?? options
  const sample = data.rows[0]?.[data.head.indexOf(col)]
  let preview = [],
    message = ''
  if (sample != null && sample.length <= 4096) {
    try {
      const { split, numbers } = textParts(action)
      preview = split(sample)
        .slice(0, 8)
        .map((v, i) => [numbers?.[i] ?? i + 1, v])
    } catch (e) {
      if (op === 'Extract text' || action.value || fixed || limit) message = e.message
    }
  }
  return (
    <>
      {op === 'Extract text' ? (
        <>
          <div className="stRow">
            {examples.map((ex) => (
              <button
                type="button"
                className="stBtn"
                key={ex}
                onClick={() => set({ ...action, expression: ex })}
              >
                {ex}
              </button>
            ))}
          </div>
          <small>{tr('MID counts from 1. The source column stays unchanged.')}</small>
        </>
      ) : (
        <>
          <div className="stRow">
            {Object.keys(splitChars).map((key) => (
              <Toggle
                key={key}
                label={key[0].toUpperCase() + key.slice(1)}
                on={action[key]}
                set={(on) => set({ ...action, [key]: on })}
              />
            ))}
            <Toggle
              label="Merge consecutive separators"
              on={action.collapse}
              set={(collapse) => set({ ...action, collapse })}
            />
          </div>
          {op === 'Split into columns' && (
            <>
              <small>
                {tr(
                  'Leave the count empty to detect it. A fixed count pads short rows and keeps extra text in the last column.',
                )}
              </small>
              {fixed && (
                <div className="stRow">
                  <strong>{tr('Keep columns')}</strong>
                  {options.map((n) => (
                    <Toggle
                      key={n}
                      label={String(n)}
                      on={chosen.includes(n)}
                      set={(on) =>
                        set({
                          ...action,
                          keep: on
                            ? [...chosen, n].sort((a, b) => a - b)
                            : chosen.filter((i) => i !== n),
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
      {message && <small role="status">{tr(message)}</small>}
      {preview.length > 0 && (
        <div className="stRow stPreview">
          <strong>{tr('Example')}</strong>
          {preview.map(([i, v]) => (
            <span key={i}>
              {i} · {v || '—'}
            </span>
          ))}
        </div>
      )}
    </>
  )
}

function switchAction(action, op) {
  return {
    ...action,
    op,
    value: '',
    other: '',
    mapOutputs: false,
    ...(op === 'Data validation' ? defaultRule : {}),
  }
}
function Actions({
  data,
  action,
  set,
  apply,
  call,
  revision,
  selected,
  saved,
  store,
  actionPanel,
  update,
}) {
  const { head } = data
  const { op, fn, col } = action
  const mapping =
    op === 'Extract data' ||
    op === 'Join columns' ||
    (op === 'Split into columns' && action.mapOutputs)
  const bulk = op === 'Bulk edit' || op === 'Find and replace'
  const f = { state: action, set }
  const matching = action.keys || [col]
  const reviewing = op === 'Duplicates' && action.rule === 'Review and merge'
  const toggle = (label, key) => (
    <Toggle label={label} on={action[key]} set={(value) => set({ ...action, [key]: value })} />
  )
  return (
    <section className="stBox" ref={actionPanel}>
      <div className="stLine">
        <Select
          label="Action"
          value={op}
          items={data.dates ? operations : operations.filter((x) => x !== 'Run JavaScript')}
          set={(op) => set(switchAction(action, op))}
        />
        {!['Run JavaScript', 'Add row', 'Add column', 'Filter', 'Find and replace'].includes(
          op,
        ) && (
          <Select
            label="Column"
            items={head}
            raw
            value={col}
            set={(col) => set({ ...action, col, keys: [col] })}
          />
        )}
        {op === 'Transform' && (
          <>
            <Select
              label="Operation"
              items={functions}
              value={fn}
              set={(fn) => set({ ...action, fn, value: '', append: true })}
            />
            {fn === 'Phone numbers' && (
              <Patch {...f} prop="value" label="Country" placeholder="US" maxLength={2} />
            )}
            {toggle('New column', 'append')}
          </>
        )}
        {op === 'Sort' && toggle('Descending', 'desc')}
        {op === 'Duplicates' && (
          <>
            <Patch
              {...f}
              prop="rule"
              label="Action on matches"
              items={[
                'Review and merge',
                'Label duplicates',
                'Duplicates only',
                'Keep first',
                'Keep last',
                'Fill blanks',
                'Combine values',
              ]}
            />
            {!reviewing && (
              <Patch
                {...f}
                prop="distance"
                label="Matching"
                labels={{ 0: 'Exact', 1: '± 1', 2: '± 2' }}
              />
            )}
          </>
        )}
        {op === 'Split into columns' && toggle('Map split columns', 'mapOutputs')}
        {!mapping && ['Split into rows', 'Split into columns'].includes(op) && (
          <Patch {...f} prop="value" label="Separator" />
        )}
        {!mapping && op === 'Split into columns' && (
          <Field
            label="Column count"
            value={action.limit ?? ''}
            type="number"
            min="1"
            max="100"
            set={(limit) => set({ ...action, limit, keep: undefined })}
          />
        )}
        {op === 'Extract text' && (
          <Field
            label="Expression"
            value={action.expression ?? examples[0]}
            maxLength={100}
            set={(expression) => set({ ...action, expression })}
          />
        )}
        {['Rename column', 'Add column'].includes(op) && (
          <Patch {...f} prop="value" label="Column name" />
        )}
        {op === 'Add column' && <Patch {...f} prop="other" label="Value" />}
        {op !== 'Run JavaScript' &&
          op !== 'Data validation' &&
          !reviewing &&
          !mapping &&
          !bulk &&
          op !== 'Convert values' &&
          op !== 'Filter' && (
            <button
              className="btn"
              disabled={op === 'Duplicates' && !matching.length}
              onClick={() => apply(action)}
            >
              <Check size={16} />
              {tr('Apply')}
            </button>
          )}
      </div>
      {op === 'Run JavaScript' && <ScriptAction {...{ data, selected, call, revision, update }} />}
      {op === 'Filter' && (
        <Filters key={revision} {...{ data, action, apply, call, saved, store }} />
      )}
      {op === 'Convert values' && (
        <ConvertValues
          key={JSON.stringify([revision, col])}
          {...{ data, action, selected, call, apply }}
        />
      )}
      {bulk && (
        <BulkEdit
          key={JSON.stringify([op, revision, col])}
          {...{ data, action, selected, call, apply }}
        />
      )}
      {op === 'Data validation' && <Validation key={revision} {...{ action, set, apply, call }} />}
      {mapping && (
        <TextColumns
          key={JSON.stringify([op, revision, col])}
          {...{ data, action, selected, call, apply }}
        />
      )}
      {!mapping && ['Split into columns', 'Split into rows', 'Extract text'].includes(op) && (
        <TextOptions data={data} action={action} set={set} />
      )}
      {op === 'Duplicates' && (
        <>
          {!reviewing && (
            <div className="stRow">
              {toggle('Trim and ignore case', 'fold')}
              {toggle('Skip blanks', 'skip')}
              {Number(action.distance) > 0 && (
                <small>{tr('Fuzzy matching · 1 column · 1,500 rows')}</small>
              )}
            </div>
          )}
          <div className="stRow">
            <Toggle
              label="All columns"
              on={matching.length === head.length}
              set={(on) => set({ ...action, keys: on ? head : [] })}
            />
            {head.map((c) => (
              <label key={c} className="stToggle">
                <input
                  type="checkbox"
                  checked={matching.includes(c)}
                  onChange={(e) =>
                    set({
                      ...action,
                      keys: e.target.checked ? [...matching, c] : matching.filter((k) => k !== c),
                    })
                  }
                />
                {c}
              </label>
            ))}
          </div>
          {reviewing && <DuplicateReview key={revision} {...{ head, action, call, apply }} />}
        </>
      )}
    </section>
  )
}
function ExportButton({ download, label, disabled }) {
  const verify = useContext(VerifyExport)
  const [working, set] = useState(false)
  return (
    <button
      className="btn"
      disabled={working || disabled}
      onClick={async () => {
        set(true)
        try {
          if (!verify || (await verify())) await download()
        } finally {
          set(false)
        }
      }}
    >
      <Download size={16} />
      {tr(label)}
    </button>
  )
}
function Output({ data, call, slug, sample, tool, visibleOnly, restrict, selected }) {
  const editor = slug === 'csv-editor'
  const [problem, report] = useState('')
  const shown = data.head.filter((_, j) => visible(data, j))
  const [opts, change] = useState({
    ...(editor
      ? { range: 'all', sorted: true, contacts: guessContacts(shown), offset: '', maxCount: '' }
      : {}),
    format:
      editor && location.hash === '#vcard'
        ? 'vcf'
        : slug === 'csv-to-sqlite'
          ? 'sqlite'
          : tool === 'excel'
            ? 'xlsx'
            : 'csv',
    delimiter: ',',
    header: data.header,
    method: methods[0],
    dialect: 'SQLite',
    quotes: false,
    amount: '1000',
    prefix: '',
    col: visibleOnly ? shown[0] : data.head[0],
    visibleOnly,
  })
  const split = !!tool && opts.method !== 'No split'
  const [plan, setPlan] = useState()
  function set(o) {
    setPlan(null)
    report('')
    if (editor && o.visibleOnly && !opts.visibleOnly) {
      const contacts = { ...o.contacts }
      for (const k of Object.keys(contacts))
        if (k !== 'custom' && !shown.includes(contacts[k])) contacts[k] = ''
      contacts.custom = contacts.custom.filter((c) => shown.includes(c.column))
      o.contacts = contacts
    }
    if (o.method !== opts.method) {
      o.amount = ['1000', '2', '1048576', '', '1000', ''][methods.indexOf(o.method)]
      if (['File size', 'Lines per file'].includes(o.method)) o.format = 'csv'
    }
    restrict(o.visibleOnly)
    change(o)
  }
  const fields = { state: opts, set }
  const file = split ? 'yepmix.zip' : 'yepmix.' + opts.format
  const vcf = opts.format === 'vcf'
  const head = opts.visibleOnly ? shown : data.head
  const rowCount =
    opts.range === 'selected'
      ? selected.length
      : opts.range === 'matches'
        ? data.scope.filter || data.query
          ? data.total
          : 0
        : data.count
  useEffect(() => report(''), [data.scope.asOf, selected])
  const slice =
    editor && opts.format === 'csv' && opts.range === 'all' && (opts.offset || opts.maxCount)
      ? exportWindow(data.count, opts)
      : { count: rowCount }
  const issue =
    slice.error ||
    (editor && !rowCount && 'No rows in this range. Choose another set of rows.') ||
    (vcf && mappingError(head, opts.contacts))
  const settings = JSON.stringify([
    'studio-v1',
    opts.method,
    opts.amount,
    opts.col,
    opts.method === 'File size' ? [opts.delimiter, opts.header, opts.quotes] : null,
  ])
  const download = () => {
    report('')
    call(
      { type: 'export', opts, split, ids: opts.range === 'selected' ? selected : undefined },
      (bytes) => save(file, bytes, vcf ? 'text/vcard;charset=utf-8' : undefined, { sample }),
      editor ? report : undefined,
    )
  }
  const button = (
    <ExportButton
      disabled={!!issue}
      label={split ? 'Download ZIP' : 'Download'}
      download={download}
    />
  )
  const count = plan?.groups.length || 0
  return (
    <div id="download" className="stBox stExport">
      <h2>
        {tr(tool ? 'Split options' : 'Export')}{' '}
        <small>
          {(slice.count ?? 0).toLocaleString()} {tr('Rows')}
        </small>
      </h2>
      {shown.length < data.head.length && (
        <div className="stRow">
          <Toggle
            label="Export visible columns only"
            on={opts.visibleOnly}
            set={(visibleOnly) =>
              set({
                ...opts,
                visibleOnly,
                col: visibleOnly && !shown.includes(opts.col) ? shown[0] : opts.col,
              })
            }
          />
          <small>
            {tr('Columns')} · {opts.visibleOnly ? shown.length : data.head.length} /{' '}
            {data.head.length}
          </small>
        </div>
      )}
      <div className="stLine">
        {tool && (
          <>
            <Patch {...fields} prop="method" label="Split by" items={methods} />
            {!split ? null : opts.method === 'Split by column' ? (
              <Patch
                {...fields}
                prop="col"
                label="Split by column"
                items={opts.visibleOnly ? shown : data.head}
                raw
              />
            ) : (
              <Patch
                {...fields}
                prop="amount"
                label={opts.method === 'File size' ? 'Bytes per file' : opts.method}
                type="number"
                min="1"
              />
            )}
            {split && (
              <Patch
                {...fields}
                prop="prefix"
                label="File prefix"
                maxLength={48}
                placeholder="001"
              />
            )}
          </>
        )}
        {!['File size', 'Lines per file'].includes(opts.method) && (
          <Patch
            {...fields}
            prop="format"
            label="Format"
            labels={{
              csv: 'CSV',
              xlsx: 'Excel',
              ...(editor ? { vcf: 'vCard (.vcf)' } : {}),
              json: 'JSON',
              jsonl: 'JSONL',
              parquet: 'Parquet',
              sqlite: 'SQLite',
              sql: 'SQL INSERT',
            }}
          />
        )}
        {opts.format === 'csv' && (
          <>
            <Patch {...fields} prop="delimiter" label="Output delimiter" labels={separators} />
            <Toggle
              label="Quote all fields"
              on={opts.quotes}
              set={(quotes) => set({ ...opts, quotes })}
            />
          </>
        )}
        {opts.format === 'sql' && (
          <Patch
            {...fields}
            prop="dialect"
            label="SQL"
            items={['SQLite', 'PostgreSQL', 'MySQL', 'SQL Server']}
            raw
          />
        )}
        {['csv', 'xlsx'].includes(opts.format) && (
          <Toggle
            label="Include header"
            on={opts.header}
            set={(header) => set({ ...opts, header })}
          />
        )}
        {split ? (
          <button
            className="stBtn"
            disabled={!data.count || !!plan}
            onClick={() => call({ type: 'plan', opts }, setPlan)}
          >
            {tr('Preview files')}
            <ArrowRight size={16} />
          </button>
        ) : editor ? null : (
          button
        )}
      </div>
      {editor && (
        <>
          {opts.range === 'all' &&
            slice.count === data.count &&
            (selected.length > 0 || data.total < data.count) && (
              <div className="stRow stScopeHint">
                <strong>{tr('This download includes every row.')}</strong>
                {selected.length > 0 && (
                  <button className="stLink" onClick={() => set({ ...opts, range: 'selected' })}>
                    {tr('Selected rows')} · {selected.length} →
                  </button>
                )}
                {data.total > 0 && data.total < data.count && (
                  <button className="stLink" onClick={() => set({ ...opts, range: 'matches' })}>
                    {tr('Matching rows')} · {data.total} →
                  </button>
                )}
              </div>
            )}
          <RowOptions {...{ data, opts, set, selected }} />
          {vcf && (
            <ContactForm
              head={head}
              map={opts.contacts}
              change={(contacts) => set({ ...opts, contacts })}
            />
          )}
          {issue ? (
            <small>{tr(issue)}</small>
          ) : problem ? (
            <small ref={toolAlert} role="alert">{problem}</small>
          ) : null}
          <div className="stRow">
            {button}
            <small>
              {slice.count ?? 0} {tr('Rows')}
            </small>
          </div>
        </>
      )}
      {opts.format === 'csv' && <small>{tr('CSV formula protection')}</small>}
      {opts.method === 'Lines per file' && (
        <small>{tr('Records stay together even if a field spans multiple lines.')}</small>
      )}
      {plan && (
        <>
          <PartList groups={plan.groups} />
          {checkoutTest && requiresPayment(tool, count, sample) ? (
            <Checkout
              key={JSON.stringify(opts)}
              count={count}
              file={plan.snapshot}
              sep={settings}
              tool={tool}
              column={0}
              accepted
            >
              {button}
            </Checkout>
          ) : (
            button
          )}
        </>
      )}
    </div>
  )
}
function actionFor(slug, head) {
  const company = slug === 'company-name-cleaner',
    phone = slug === 'phone-number-extractor'
  const col =
    head.find((h) =>
      company
        ? /company|business|organization/i.test(h)
        : phone
          ? /phone|contact|tel/i.test(h)
          : false,
    ) || head[0]
  return {
    op: slug === 'csv-editor' && location.hash === '#javascript' ? 'Run JavaScript' : 'Transform',
    fn: company ? 'Company name' : phone ? 'Phone numbers' : 'Trim spaces',
    col,
    second: head[1] || col,
    test: 'Contains',
    append: true,
    value: '',
    other: '',
    rule: 'Review and merge',
    distance: '0',
    skip: true,
    fold: true,
  }
}
function Grid({
  data,
  call,
  apply,
  action,
  set,
  selected,
  select,
  visibleOnly,
  error,
  fail,
  addColumn,
  gridCommand,
  collection,
  dirty,
  saved,
  opened,
}) {
  const [showDates, toggleDates] = useState(false)
  const dated = showDates && data.dates
  const [transfer, notice] = useState()
  const receipt = useRef()
  useEffect(() => {
    if (transfer) receipt.current?.scrollIntoView({ block: 'nearest' })
  }, [transfer])
  function finish(out) {
    if (out.entry) opened(out)
    else select([])
    notice({
      target: out.target,
      ready: out.ready,
      blocked: out.blocked,
      move: !!out.entry,
      source: collection?.id,
    })
  }
  function destination() {
    if (
      (dirty || !collection) &&
      !window.confirm(tr('Replace the current table? Unsaved changes will be lost.'))
    )
      return
    call({ type: 'openCollection', entry: transfer.target }, (out) => {
      notice(null)
      opened(out)
    })
  }
  const anchor = useRef()
  const [term, search] = useState(data.query),
    [edit, editing] = useState(null)
  const { query, page, total, rows, head, ids } = data
  const cols = head
    .map((name, j) => ({ name, j, prop: data.properties?.[j] ?? {}, type: data.types?.[j] }))
    .filter((c) => visible(data, c.j))
  const [drawer, setDrawer] = useState()
  const open = (d) => {
    fail('')
    setDrawer(d)
  }
  const sheet = { data, call, apply, drawer, error, close: () => open(null) }
  const keys = useGridKeys({ data, cols, apply, call, selected, select, open, addColumn, fail })
  useImperativeHandle(gridCommand, () => ({
    add: () => open({ kind: 'record' }),
    paste: () => open({ kind: 'paste' }),
    search: () => keys.handlers.ref.current.querySelector('input[type=search]').focus(),
  }))
  const sized = cols.some((c) => c.prop.width)
  const columnWidth = (c) => c.prop.width || 190
  const show = (q, p) => call({ type: 'show', query: q, page: p, col: action.col })
  const { order } = data.scope
  function sort(col) {
    const next = order?.col !== col ? { col, desc: false } : order.desc ? null : { col, desc: true }
    call({ type: 'show', order: next, refresh: true })
  }
  const checked = keys.range ?? new Set(selected)
  function choose(id, on, range) {
    const last = anchor.current
    anchor.current = id
    function toggle(items) {
      const result = new Set(selected)
      for (const i of items)
        if (on) result.add(i)
        else result.delete(i)
      select([...result])
    }
    if (range && last != null)
      call({ type: 'viewIds' }, (items) => {
        const a = items.indexOf(last),
          b = items.indexOf(id)
        toggle(a >= 0 && b >= 0 ? items.slice(Math.min(a, b), Math.max(a, b) + 1) : [id])
      })
    else toggle([id])
  }
  useEffect(() => {
    anchor.current = undefined
  }, [data.scope.asOf])
  useEffect(() => {
    search(data.query)
    editing(null)
    setDrawer(null)
  }, [data])
  return (
    <section id="records" className="stGridView" {...keys.handlers}>
      {drawer?.kind === 'record' && <RecordForm {...sheet} />}
      {drawer?.kind === 'merge' && <MergeRecords {...sheet} selected={selected} />}
      {drawer?.kind === 'paste' && <PasteRecords {...sheet} />}
      {drawer?.kind === 'cells' && keys.box && (
        <PasteRange {...sheet} box={keys.box} cols={cols} paste={keys.pasteRange} />
      )}
      <div className="stRow">
        <div className="stSearch">
          <input
            type="search"
            aria-label={tr('Search')}
            value={term}
            placeholder={tr('Search')}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') show(term, 0)
            }}
          />
          <button onClick={() => show(term, 0)} aria-label={tr('Search')}>
            <Search size={16} />
          </button>
        </div>
        <strong>
          {total} / {data.count} {tr('Rows')}
        </strong>
        <button
          className="stBtn"
          disabled={!selected.length}
          onClick={() => apply({ op: 'Delete rows', ids: selected })}
        >
          {tr('Delete rows')} ({selected.length})
        </button>
        <button className="stBtn" onClick={() => open({ kind: 'paste' })}>
          <ClipboardPaste size={15} />
          {tr('Paste rows')}
        </button>
        <button className="stBtn" onClick={() => open({ kind: 'record' })}>
          <Plus size={15} />
          {tr('New record')}
        </button>
      </div>
      <div className="stRow stSelection">
        <button
          className="stLink"
          disabled={!total}
          onClick={() => call({ type: 'viewIds' }, (items) => select(items))}
        >
          {tr('Select all matches')}
        </button>
        <button
          className="stBtn stSelectCells"
          disabled={!total}
          aria-pressed={keys.selecting}
          onClick={keys.toggleMode}
        >
          {tr('Select cells')}
        </button>
        {data.dates && <Toggle label="Record dates" on={showDates} set={toggleDates} />}
        {selected.length > 0 && (
          <>
            <button className="stLink" onClick={() => select([])}>
              {tr('Clear selection')}
            </button>
            <button className="stBtn" onClick={() => set({ ...action, op: 'Bulk edit' })}>
              {tr('Bulk edit')} ({selected.length})
            </button>
            {gridCommand && (
              <Transfer active={collection} {...{ dirty, selected, data, call, finish, saved }} />
            )}
            <SelectionTools {...{ selected, call, data, open, visibleOnly }} copy={keys.copy} />
          </>
        )}
      </div>
      {transfer && transfer.source === collection?.id && (
        <div className="stRow stImportCounts" role="status" ref={receipt}>
          <strong>
            {tr(transfer.move ? 'Rows moved' : 'Rows copied')} · {transfer.ready} →{' '}
            {transfer.target.name}
          </strong>
          {!!transfer.blocked && (
            <span>
              {tr('Skipped rows')} · {transfer.blocked}
            </span>
          )}
          <button className="stBtn" onClick={destination}>
            {tr('Open destination')}
          </button>
          <button className="stMini" aria-label={tr('Close')} onClick={() => notice(null)}>
            <X size={15} />
          </button>
        </div>
      )}
      {edit && (
        <CellEditor
          commit={keys.commit}
          {...{ edit, apply }}
          cancel={() => {
            editing(null)
            keys.cancel(edit)
            fail('')
          }}
          editing={editing}
          type={data.types?.[head.indexOf(edit.col)]}
        />
      )}
      <div className="tableWrap">
        <table
          style={
            sized
              ? {
                  tableLayout: 'fixed',
                  width: 100 + (dated ? 430 : 0) + cols.reduce((n, c) => n + columnWidth(c), 0),
                }
              : undefined
          }
        >
          {sized && (
            <colgroup>
              <col style={{ width: 100 }} />
              {cols.map((c) => (
                <col key={c.j} style={{ width: columnWidth(c) }} />
              ))}
              {dated && (
                <>
                  <col style={{ width: 215 }} />
                  <col style={{ width: 215 }} />
                </>
              )}
            </colgroup>
          )}
          <thead>
            <tr>
              <th>#</th>
              {cols.map(({ name: h, j, prop }) => (
                <th
                  key={h}
                  className={action.col === h ? 'highlight' : ''}
                  aria-sort={
                    order?.col === h ? (order.desc ? 'descending' : 'ascending') : undefined
                  }
                >
                  <div className="stSortHead">
                    <button
                      className="stHeading"
                      title={h}
                      onClick={() => set({ ...action, col: h, keys: [h] })}
                    >
                      {h}
                    </button>
                    {prop.unique && <KeyRound size={14} aria-label={tr('Unique values')} />}
                    {prop.description && <ColumnNote name={h} note={prop.description} />}
                    {data.types?.[j] && <small>{tr(data.types[j])}</small>}
                    <button
                      className="stSort"
                      onClick={() => sort(h)}
                      aria-label={tr('Sort') + ' · ' + h}
                      title={tr('Sort view')}
                    >
                      {order?.col !== h ? (
                        <ArrowUpDown size={14} />
                      ) : order.desc ? (
                        <ArrowDown size={14} />
                      ) : (
                        <ArrowUp size={14} />
                      )}
                    </button>
                  </div>
                  <Resize col={h} apply={apply} />
                </th>
              ))}
              {dated && (
                <>
                  <th>{tr('Created at')} · UTC</th>
                  <th>{tr('Updated at')} · UTC</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={ids[i]} className={checked.has(ids[i]) ? 'highlight' : ''}>
                <td onPointerEnter={(e) => keys.extendDrag(e, i)}>
                  <div className="stRowIndex">
                    <label>
                      <input
                        onPointerDown={(e) => keys.startDrag(e, i)}
                        type="checkbox"
                        checked={checked.has(ids[i])}
                        onChange={(e) => choose(ids[i], e.target.checked, e.nativeEvent.shiftKey)}
                      />
                      {ids[i] + 1}
                    </label>
                    <button
                      className="stOpenRecord"
                      title={tr('Edit record')}
                      aria-label={tr('Edit record') + ' · ' + (ids[i] + 1)}
                      onClick={() => open({ kind: 'record', row: ids[i] })}
                    >
                      <PanelRightOpen size={14} />
                    </button>
                  </div>
                </td>
                {cols.map(({ j, type, prop }, k) => {
                  const x = r[j],
                    href = linkFor(type, x),
                    checkedValue = type === 'Checkbox' ? asBoolean(x, !!prop.aliases) : undefined
                  return (
                    <td key={j} data-cell={i + '-' + k} {...keys.cellEvents(i, k)}>
                      {type === 'Checkbox' && (!x.trim() || checkedValue !== undefined) ? (
                        <input
                          className="stBoolean"
                          type="checkbox"
                          aria-label={head[j] + ' ' + (ids[i] + 1)}
                          checked={checkedValue === true}
                          ref={(el) => {
                            if (el) el.indeterminate = !x.trim()
                          }}
                          onChange={(e) =>
                            apply({
                              op: 'Edit cell',
                              row: ids[i],
                              col: head[j],
                              value: e.target.checked ? 'TRUE' : 'FALSE',
                            })
                          }
                        />
                      ) : (
                        <div className="stCellText">
                          <button
                            title={tr('Edit cell')}
                            aria-label={head[j] + ' ' + (ids[i] + 1)}
                            onClick={() =>
                              editing({ op: 'Edit cell', row: ids[i], col: head[j], value: x })
                            }
                          >
                            {x || ' '}
                          </button>
                          {href && (
                            <a
                              className="stMini"
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={tr('Open link') + ' · ' + head[j] + ' ' + (ids[i] + 1)}
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                        </div>
                      )}
                    </td>
                  )
                })}
                {dated &&
                  data.dates[i].map((ms, j) => (
                    <td className="stRecordDate" key={'date' + j}>
                      <time dateTime={new Date(ms).toISOString()}>
                        {new Date(ms).toISOString().slice(0, -1).replace('T', ' ')}
                      </time>
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(keys.selecting || keys.box) && (
        <div className="stRow stCellTools">
          {keys.box ? (
            <>
              <strong>
                {tr('Selected cells')} · {keys.box.bottom - keys.box.top + 1} ×{' '}
                {keys.box.right - keys.box.left + 1}
              </strong>
              <button className="stBtn" onClick={keys.copyRange}>
                {tr('Copy cells')}
              </button>
              <button className="stBtn" onClick={() => open({ kind: 'cells' })}>
                {tr('Paste cells')}
              </button>
              <button className="stLink" onClick={keys.clearCells}>
                {tr('Clear cell selection')}
              </button>
            </>
          ) : (
            <small>{tr('Select the first and last cells of a rectangle.')}</small>
          )}
        </div>
      )}
      {keys.message && <small role="status">{keys.message}</small>}
      {keys.fallback != null && (
        <textarea
          aria-label={tr('Copy visible cells')}
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={keys.fallback}
        />
      )}
      <details className="stKeys">
        <summary>{tr('Keyboard shortcuts')}</summary>
        <p>{tr('Focus a cell with Tab or press Esc after clicking a cell.')}</p>
        <div>
          {[
            ['← ↑ ↓ →', 'Navigate cells'],
            ['Shift + ← / →', 'Select cells'],
            ['Enter', 'Edit cell'],
            ['Esc', 'Cancel'],
            ['Space', 'Edit record'],
            ...(gridCommand
              ? [
                  ['Ctrl / ⌘ + K', 'Commands'],
                  ['N', 'New collection'],
                ]
              : []),
            ['C', 'New record'],
            ['P', 'Add column'],
            ['Ctrl / ⌘ + F', 'Search'],
            ['Ctrl / ⌘ + A', 'Select all matches'],
            ['Ctrl / ⌘ + C', 'Copy visible cells'],
            ['Ctrl / ⌘ + V', 'Paste cells or append rows'],
            ['Ctrl / ⌘ + Z', 'Undo'],
            ['Ctrl / ⌘ + Shift + Z', 'Redo'],
          ].map(([key, label]) => (
            <span key={key}>
              <kbd>{key}</kbd>
              {tr(label)}
            </span>
          ))}
        </div>
      </details>
      <div className="stRow stPager">
        <small>
          {tr(
            'Click to edit. Drag across cells to select a range. Shift-click checkboxes to select rows.',
          )}
        </small>
        <button className="stBtn" disabled={!page} onClick={() => show(query, page - 1)}>
          ←
        </button>
        {page + 1} / {Math.max(1, Math.ceil(total / 25))}
        <button
          className="stBtn"
          disabled={(page + 1) * 25 >= total}
          onClick={() => show(query, page + 1)}
        >
          →
        </button>
      </div>
    </section>
  )
}

export default function Studio({ slug, onActive }) {
  const diff = slug === 'csv-diff'
  const tool =
    slug === 'split-csv-by-column' ? 'csv' : slug === 'split-excel-by-column' ? 'excel' : null
  const addColumn = useRef(),
    gridCommand = useRef(),
    actionPanel = useRef()
  const worker = useRef(null),
    recipe = useRef(null)
  const [files, list] = useState(),
    [view, configure] = useState(),
    [sample, mark] = useState(false)
  const [data, display] = useState(),
    [action, set] = useState(),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const [input, setInput] = useState()
  const access = useResultAccess(data?.count ? input : undefined, sample, 'studio-source')
  const [revision, bump] = useState(0)
  const [importMode, setImportMode] = useState('Stack rows')
  const [selected, selectRows] = useState([])
  const [saved, saveFilters] = useState([])
  const [collection, activate] = useState(null)
  const [dirty, modified] = useState(false)
  function store(items) {
    saveFilters(items)
    modified(true)
  }
  function connected(entry, changed = false) {
    activate(entry)
    modified(changed)
  }
  function opened({ entry, data, saved, snapshot }) {
    setInput(snapshot)
    list([[{ name: entry.name }]])
    configure({ sheets: [0] })
    saveFilters(saved)
    mark(false)
    restrict(false)
    connected(entry, !entry.id)
    update(data, { type: 'start' })
  }
  const [visibleOnly, restrict] = useState(false)
  useEffect(() => () => worker.current?.terminate(), [])
  useEffect(() => {
    onActive(Boolean(files))
  }, [files, onActive])
  function reset() {
    worker.current?.terminate()
    worker.current = null
    setInput(undefined)
    list(null)
    saveFilters([])
    connected(null)
    selectRows([])
    display(null)
    fail('')
    wait(false)
  }
  function update(next, request) {
    if (!next.properties?.some((p) => p?.hidden)) restrict(false)
    if (request.type !== 'show' || request.refresh || data?.query !== next.query) selectRows([])
    if (['step', 'go', 'restore', 'reverse'].includes(request.type)) modified(true)
    if (
      request.type === 'restore' ||
      ['Paste rows', 'Paste cells', 'New record', 'Add row', 'Edit cell', 'Edit record'].includes(
        request.step?.op,
      )
    )
      mark(false)
    display(next)
    const fallback = actionFor(slug, next.head)
    if (!action || !next.head.includes(action.col) || request.type === 'start') set(fallback)
    else
      set({
        ...action,
        keys: action.keys?.filter((k) => next.head.includes(k)),
        second: next.head.includes(action.second) ? action.second : fallback.second,
      })
    if (request.type !== 'show') bump((n) => n + 1)
  }
  function call(request, done = update, onError = fail) {
    if (!worker.current)
      worker.current = new Worker(new URL('./studio.worker.js', import.meta.url), {
        type: 'module',
      })
    const w = worker.current
    wait(request.type === 'script' ? 'script' : true)
    fail('')
    w.onmessage = ({ data: { output, error, identity } }) => {
      const grant = data?.count && input ? access.identity : { ...identity, sample }
      labelResult(output, grant)
      if (output?.report) labelResult(output.report, grant)
      wait(false)
      if (error) onError(errorText(error))
      else done(output, request)
    }
    w.onerror = () => {
      reset()
      fail(tr('Import failed. Check the file format and try again.'))
    }
    w.postMessage({ col: action?.col, ...request })
  }
  function load(files, sample, opts) {
    if (diff && files.length !== 2) {
      fail(tr('Choose original, then updated.'))
      return
    }
    restrict(false)
    setInput(sourceFiles(files))
    setImportMode(opts.reviewColumns ? 'Map columns' : 'Stack rows')
    mark(sample)
    call({ type: 'load', files, opts, editor: slug === 'csv-editor' }, (info) => {
      list(info)
      const view = {
        diff,
        sheets: info.map(() => 0),
        source: false,
      }
      configure(view)
      if (!diff && !opts.reviewColumns && info.length === 1 && info[0].length === 1)
        call({ type: 'start', view, col: actionFor(slug, info[0][0].head).col })
    })
  }
  const apply = (step) =>
    call({
      type: 'step',
      step,
      page: ['Add row', 'New record', 'Paste rows'].includes(step.op)
        ? Math.floor(data.count / 25)
        : step.op === 'Resize column'
          ? data.page
          : step.op === 'Paste cells'
            ? Math.floor(step.ids[0] / 25)
            : ['Edit cell', 'Edit record'].includes(step.op)
              ? Math.floor(step.row / 25)
              : 0,
    })
  const select = (next) => {
    set(next)
    if (action.col !== next.col)
      call({ type: 'show', query: data.query, page: data.page, col: next.col }, display)
  }
  const back = () => {
    if (
      data.steps.length &&
      !window.confirm(tr('Return to the original files and discard your edits?'))
    )
      return
    if (slug === 'csv-editor' && files.length === 1) setImportMode('Map columns')
    display(null)
    fail('')
  }
  if (!access.full)
    return (
      <div className="studio">
        <button className="link" onClick={reset}>
          {tr('Start over')}
        </button>
        {access.gate(
          <p>
            {data.count} {tr('Rows')} · {tr('Limited preview')}
          </p>,
        )}
      </div>
    )
  const reusable =
    data &&
    !data.manual &&
    !data.steps.slice(0, data.cursor).some((op) => op === 'Edit cell' || op === 'Delete rows')
  return (
    <div className="studio">
      {busy && (
        <div className={busy === 'script' ? 'stRow scriptWait' : 'stRow'} role="status">
          {tr('Processing…')}{' '}
          <button
            className="stBtn"
            onClick={
              busy === 'script'
                ? () => worker.current?.postMessage({ type: 'cancelScript' })
                : reset
            }
          >
            {tr('Cancel')}
          </button>
        </div>
      )}
      {error && (
        <div className="stError" ref={toolAlert} role="alert">
          {error}
        </div>
      )}
      <fieldset disabled={!!busy}>
        {slug === 'csv-editor' && (!files || data) && (
          <Collections
            active={collection}
            commands={
              data
                ? [
                    ['New record', () => gridCommand.current.add()],
                    ['Paste rows', () => gridCommand.current.paste()],
                    ['Add column', () => addColumn.current?.()],
                    ['Search', () => gridCommand.current.search()],
                    ...(data.cursor
                      ? [['Undo', () => call({ type: 'go', at: data.cursor - 1 })]]
                      : []),
                    ...(data.cursor < data.steps.length
                      ? [['Redo', () => call({ type: 'go', at: data.cursor + 1 })]]
                      : []),
                    ...(!collection || data.count
                      ? operations
                          .filter((op) => op !== 'Add column')
                          .map((op) => [
                            op,
                            () => {
                              select(switchAction(action, op))
                              requestAnimationFrame(() => {
                                actionPanel.current?.scrollIntoView({ block: 'center' })
                                actionPanel.current
                                  ?.querySelector('[role=combobox]')
                                  ?.focus({ preventScroll: true })
                              })
                            },
                          ])
                      : []),
                  ]
                : []
            }
            {...{ files, data, call, saved, dirty, opened, connected, busy }}
          />
        )}
        {!files ? (
          <Import slug={slug} load={load} />
        ) : (
          <>
            <div className="stRow stTitle">
              <strong>
                {diff && !data
                  ? tr('Compare CSV Files')
                  : !data && slug === 'csv-editor'
                    ? tr('Import settings')
                    : collection?.name || files.map((s) => s[0].name).join(' + ')}
              </strong>
              {data &&
                !collection &&
                (slug === 'csv-editor' || files.length > 1 || files[0].length > 1) && (
                  <button className="stBtn" onClick={back}>
                    {tr('Import settings')}
                  </button>
                )}
              <button
                className="stBtn"
                onClick={() => {
                  if (
                    !collection ||
                    !dirty ||
                    window.confirm(tr('Replace the current table? Unsaved changes will be lost.'))
                  )
                    reset()
                }}
              >
                <X size={15} />
                {tr('Start over')}
              </button>
            </div>
            {data && slug === 'csv-editor' && (
              <div className="stRow stJumps">
                <button onClick={() => document.getElementById('records')?.scrollIntoView()}>
                  {tr('View table')} · {data.total} ↓
                </button>
                {(!collection || data.count > 0) && (
                  <button onClick={() => document.getElementById('download')?.scrollIntoView()}>
                    {tr('Export')} ↓
                  </button>
                )}
              </div>
            )}
            {!data ? (
              <div className="stBox">
                {slug === 'csv-editor' && (
                  <div className="stTabs">
                    {[
                      files.length > 1 ? 'Stack rows' : 'Quick import',
                      'Map columns',
                      ...(files.length > 1 ? ['Match across files'] : []),
                      ...(files.length === 2 ? ['Update from file'] : []),
                    ].map((mode) => (
                      <button
                        key={mode}
                        aria-pressed={
                          importMode === mode ||
                          (mode === 'Quick import' && importMode === 'Stack rows')
                        }
                        onClick={() => {
                          setImportMode(mode)
                          fail('')
                        }}
                      >
                        {tr(mode)}
                      </button>
                    ))}
                  </div>
                )}
                {files.map((s, i) =>
                  (diff || (importMode === 'Map columns' && files.length > 1)) &&
                  s.length === 1 ? null : (
                    <div className="stLine" key={i}>
                      <strong>
                        {i + 1}. {s[0].name}
                      </strong>
                      {s.length > 1 && (
                        <Select
                          label="Sheet"
                          items={s.map((x) => x.sheet)}
                          raw
                          value={s[view.sheets[i]].sheet}
                          set={(v) => {
                            const idx = s.findIndex((x) => x.sheet === v)
                            configure({
                              ...view,
                              sheets: view.sheets.map((n, j) => (i === j ? idx : n)),
                              mapping: undefined,
                              comparison: undefined,
                              output: undefined,
                            })
                          }}
                        />
                      )}
                      <small>
                        {s[view.sheets[i]].count} {tr('Rows')}
                      </small>
                    </div>
                  ),
                )}
                {diff ? (
                  <CsvDiff
                    key={view.sheets.join(',')}
                    tables={files.map((s, i) => s[view.sheets[i]])}
                    {...{ call, view, configure }}
                    clear={() => fail('')}
                  />
                ) : importMode === 'Map columns' ? (
                  <ImportColumns
                    key={view.sheets.join(',')}
                    tables={files.map((s, i) => s[view.sheets[i]])}
                    {...{ view, configure, call }}
                    clear={() => fail('')}
                  />
                ) : importMode === 'Update from file' ? (
                  <UpdateFile
                    key={view.sheets.join(',')}
                    tables={files.map((s, i) => s[view.sheets[i]])}
                    sheets={view.sheets}
                    call={call}
                  />
                ) : importMode === 'Match across files' ? (
                  <CrossMatch
                    key={view.sheets.join(',')}
                    tables={files.map((s, i) => s[view.sheets[i]])}
                    sheets={view.sheets}
                    call={call}
                  />
                ) : (
                  <div className="stRow">
                    {files.length > 1 && (
                      <Toggle
                        label="Source file"
                        on={view.source}
                        set={(source) => configure({ ...view, source })}
                      />
                    )}
                    <button
                      className="btn"
                      onClick={() =>
                        call({
                          type: 'start',
                          view: { ...view, mapping: undefined },
                          col: actionFor(slug, files[0][view.sheets[0]].head).col,
                        })
                      }
                    >
                      {tr('Import')}
                      <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <ImportSummary summary={data.importSummary} />
                {tool && (
                  <Output
                    key={revision}
                    {...{ data, call, slug, sample, tool, visibleOnly, restrict, selected }}
                  />
                )}
                <div className="stRow">
                  <button
                    className="stBtn"
                    disabled={!data.cursor}
                    onClick={() => call({ type: 'go', at: data.cursor - 1 })}
                  >
                    <Undo2 size={15} />
                    {tr('Undo')}
                  </button>
                  <button
                    className="stBtn"
                    disabled={data.cursor === data.steps.length}
                    onClick={() => call({ type: 'go', at: data.cursor + 1 })}
                  >
                    <Redo2 size={15} />
                    {tr('Redo')}
                  </button>
                  <small>
                    {data.cursor} / {data.steps.length}{' '}
                    {data.cursor ? tr(data.steps[data.cursor - 1]) : ''}
                  </small>
                  <button
                    className="stBtn"
                    disabled={!reusable || !data.cursor}
                    onClick={() =>
                      call({ type: 'save' }, (o) =>
                        save('yepmix-steps.json', o, 'application/json', { sample: true }),
                      )
                    }
                  >
                    {tr('Save steps')}
                  </button>
                  <button className="stBtn" onClick={() => recipe.current.click()}>
                    {tr('Load steps')}
                  </button>
                  <input
                    type="file"
                    ref={recipe}
                    hidden
                    accept=".json"
                    onChange={(e) => {
                      const file = e.target.files[0]
                      if (file) {
                        if (file.size <= 1024 ** 2) call({ type: 'restore', file })
                        else fail(tr('Output too large'))
                      }
                      e.target.value = ''
                    }}
                  />
                </div>
                <Changes entries={data.changes} call={call} />
                {(data.scope.filter || data.query || data.scope.order) && (
                  <div className="stRow stViewNotice">
                    <strong>
                      {tr('Matching rows')} · {data.total} / {data.count}
                    </strong>
                    <button
                      className="stBtn"
                      onClick={() =>
                        call({ type: 'show', filter: null, order: null, query: '', refresh: true })
                      }
                    >
                      {tr('Clear view')}
                    </button>
                    {slug === 'csv-editor' && (
                      <button
                        className="stBtn"
                        disabled={!data.total}
                        onClick={() =>
                          call({ type: 'filteredCSV', visibleOnly }, (out) =>
                            save('yepmix-filtered.csv', out, 'text/csv;charset=utf-8'),
                          )
                        }
                      >
                        <Download size={14} />
                        {tr('Export matches')}
                      </button>
                    )}
                    <small>
                      {tr(
                        slug === 'csv-editor'
                          ? 'Choose which rows to download in Export.'
                          : 'The main download still includes all rows.',
                      )}
                    </small>
                    {data.properties?.some((p) => p?.hidden) && (
                      <small>
                        {tr(visibleOnly ? 'Export visible columns only' : 'All columns')}
                      </small>
                    )}
                  </div>
                )}
                <ManageColumns
                  addColumn={addColumn}
                  key={'columns-' + revision}
                  {...{ data, call, apply }}
                />
                {(!collection || data.count > 0) && (
                  <>
                    <Actions
                      actionPanel={actionPanel}
                      update={update}
                      {...{
                        data,
                        action,
                        set: select,
                        apply,
                        call,
                        revision,
                        selected,
                        saved,
                        store,
                      }}
                    />
                    <UpdateLog info={data.update} call={call} />
                    <MergeLog merge={data.merge} call={call} />
                    <Reports reports={data.reports} call={call} />
                    <ColumnStats
                      key={JSON.stringify([revision, action.col])}
                      col={action.col}
                      {...{ data, selected, call }}
                    />
                  </>
                )}
                {collection && !data.count && (
                  <small>
                    {tr(
                      'Start with an empty table. Use Manage columns to add more fields. Save when you want to keep it.',
                    )}
                  </small>
                )}
                <Grid
                  {...{
                    data,
                    call,
                    apply,
                    action,
                    set: select,
                    selected,
                    select: selectRows,
                    visibleOnly,
                    error,
                    fail,
                    addColumn,
                    collection,
                    dirty,
                    saved,
                    opened,
                    gridCommand: slug === 'csv-editor' ? gridCommand : undefined,
                  }}
                />
                {!tool && (!collection || data.count > 0) && (
                  <Output
                    key={revision}
                    {...{ data, call, slug, sample, tool, visibleOnly, restrict, selected }}
                  />
                )}
              </>
            )}
          </>
        )}
      </fieldset>
    </div>
  )
}
