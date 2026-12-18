import { toolAlert } from './usage'
import { useResultAccess, sourceFiles } from './ResultAccess'
import { useMemo as useSource } from 'react'
import { useRef, useState } from 'react'
import {
  FileSpreadsheet,
  ArrowRight,
  Download,
  ChevronLeft,
  ChevronRight,
  Search,
  ReceiptText,
  Landmark,
} from 'lucide-react'
import { Dropdown } from './Dropdown'
import { locale, route, tr, errorText, translated } from './i18n'
import { readFiles } from './readFiles.js'
import { save } from './download'
import {
  exampleInvoices,
  examplePayments,
  reconcile,
  suggest,
  statuses,
  type Ledger,
  type Report,
  type Mapping,
} from './reconcile'
import type { Sheet } from './mailMerge'
import './reconcile.css'

type Source = Ledger & { sheets: Sheet[]; file?: File }
const choices = (values: string[]) => values.map((label, i) => ({ label, value: String(i) }))
const headings = [
  'Invoice number',
  'Currency',
  'Invoice amount',
  'Net received',
  'Balance due',
  'Payments',
  'Status',
]
const labels = [
  ...headings,
  ...statuses,
  'Record',
  'Payment ID',
  'Payment amount',
  'Reconciliation',
  'Exceptions',
]
const sides = ['Invoices', 'Payments'] as const
const money = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const format = (n: number | null) => (n === null ? '—' : money.format(n / 100))
function source(sheets: Sheet[], incoming: boolean, file?: File, index = 0): Source {
  const sheet = sheets[index]
  return { sheet, sheets, file, columns: suggest(sheet.head, incoming) }
}

function Input({
  incoming,
  data,
  disabled,
  change,
  open,
}: {
  incoming: boolean
  data?: Source
  disabled: boolean
  change: (s: Source) => void
  open: (files: FileList) => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  const [drag, hover] = useState(false)
  const title = tr(incoming ? 'Payments' : 'Invoices')
  const example = incoming ? examplePayments : exampleInvoices
  async function template() {
    const { csv } = await import('./data.js')
    save(incoming ? 'payments.csv' : 'invoices.csv', csv(example), 'text/csv', { sample: true })
  }
  const Icon = incoming ? Landmark : ReceiptText
  const prefix = title + ' · '
  function column(key: Exclude<keyof Mapping, 'comma'>, name: string, empty = 'Choose column') {
    if (!data) return
    const { sheet, columns } = data
    return (
      <div>
        <span>{tr(name)}</span>
        <Dropdown
          label={prefix + tr(name)}
          disabled={disabled}
          value={String(columns[key])}
          options={[{ value: '-1', label: tr(empty) }, ...choices(sheet.head)]}
          onChange={(v) => change({ ...data, columns: { ...columns, [key]: Number(v) } })}
        />
      </div>
    )
  }
  return (
    <section className="ledger">
      <div className="ledgerTitle">
        <h2>
          <Icon size={21} />
          {title}
        </h2>
        <button
          className="link"
          disabled={disabled}
          aria-label={prefix + tr('Download template')}
          onClick={template}
        >
          <Download size={15} />
          {tr('Download template')}
        </button>
      </div>
      <input
        type="file"
        hidden
        ref={picker}
        aria-label={title}
        accept=".xlsx,.csv"
        disabled={disabled}
        onChange={(e) => {
          if (e.target.files?.length) open(e.target.files)
          e.target.value = ''
        }}
      />
      {!data ? (
        <div
          className={'drop' + (drag ? ' dragging' : '')}
          onDragOver={(e) => {
            e.preventDefault()
            hover(true)
          }}
          onDragLeave={() => hover(false)}
          onClick={() => !disabled && picker.current?.click()}
          onDrop={(e) => {
            e.preventDefault()
            hover(false)
            if (!disabled) open(e.dataTransfer.files)
          }}
        >
          <FileSpreadsheet size={34} />
          <p>{tr(incoming ? 'One row per payment or refund' : 'One row per invoice')}</p>
          <button
            className="btn"
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation()
              picker.current?.click()
            }}
          >
            {tr(incoming ? 'Choose payments' : 'Choose invoices')}
          </button>
          <div className="limits">CSV · XLSX · 10 MB</div>
        </div>
      ) : (
        <>
          <div className="ledgerFile">
            <strong>{data.file?.name || tr('Free sample')}</strong> · {data.sheet.rows.length}{' '}
            {tr('Rows')}
            {data.file && (
              <button className="link" disabled={disabled} onClick={() => picker.current?.click()}>
                {tr('Replace file')}
              </button>
            )}
          </div>
          <div className="ledgerFields">
            {data.sheets.length > 1 && (
              <div>
                <span>{tr('Worksheet')}</span>
                <Dropdown
                  label={prefix + tr('Worksheet')}
                  disabled={disabled}
                  value={String(data.sheets.indexOf(data.sheet))}
                  options={choices(data.sheets.map((s) => s.sheet))}
                  onChange={(v) => change(source(data.sheets, incoming, data.file, Number(v)))}
                />
              </div>
            )}
            {column('ref', 'Invoice number')}
            {column('amount', incoming ? 'Payment amount' : 'Invoice amount')}
            {column('currency', 'Currency', 'Single currency')}
            <div>
              <span>{tr('Decimal separator')}</span>
              <Dropdown
                disabled={disabled}
                label={prefix + tr('Decimal separator')}
                value={String(+data.columns.comma)}
                options={choices(['1234.56', '1234,56'])}
                onChange={(v) =>
                  change({ ...data, columns: { ...data.columns, comma: v === '1' } })
                }
              />
            </div>
            {incoming && column('transaction', 'Payment ID', 'Skip ID check')}
          </div>
        </>
      )}
    </section>
  )
}

function Results({
  report,
  download,
  busy,
}: {
  report: Report
  download: () => void
  busy: boolean
}) {
  const [filter, setFilter] = useState('')
  const [query, search] = useState('')
  const [page, go] = useState(0)
  const visible = report.entries.filter(
    (e) =>
      (!filter || e.status === filter) && e.ref.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const size = 20
  const pages = Math.max(1, Math.ceil(visible.length / size))
  return (
    <section className="reconResults">
      <div className="reconBar">
        <h2>{tr('Reconciliation')}</h2>
        <button className="btn" onClick={download} disabled={busy}>
          <Download />
          {tr(busy ? 'Preparing…' : 'Download full report')} · XLSX
        </button>
      </div>
      <div className="reconFilters">
        {['', ...statuses].map((s) => (
          <button
            key={s}
            aria-pressed={s === filter}
            onClick={() => {
              setFilter(s)
              go(0)
            }}
          >
            {tr(s || 'All')}{' '}
            <b>{s ? report.entries.filter((e) => e.status === s).length : report.entries.length}</b>
          </button>
        ))}
      </div>
      <div className="reconBar">
        <label>
          <Search size={16} />
          <input
            type="search"
            value={query}
            placeholder={tr('Find invoice number')}
            aria-label={tr('Find invoice number')}
            onChange={(e) => {
              search(e.target.value)
              go(0)
            }}
          />
        </label>
        {pages > 1 && (
          <div className="reconPages">
            <button disabled={!page} onClick={() => go(page - 1)} aria-label={tr('Previous page')}>
              <ChevronLeft size={18} />
            </button>
            {page + 1} / {pages}
            <button
              disabled={page + 1 >= pages}
              onClick={() => go(page + 1)}
              aria-label={tr('Next page')}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      <div className="reconScroll">
        <table>
          <thead>
            <tr>
              {headings.map((h) => (
                <th key={h}>{tr(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(page * size, (page + 1) * size).map((e) => (
              <tr key={e.currency + '|' + e.ref}>
                <td>{e.ref}</td>
                {[
                  e.currency || '—',
                  format(e.billed),
                  format(e.received),
                  format(e.balance),
                  e.count,
                ].map((value, i) => (
                  <td key={i} data-label={tr(headings[i + 1])}>
                    {value}
                  </td>
                ))}
                <td>
                  <span className={e.status === 'Paid in full' ? 'settled' : ''}>
                    {tr(e.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!visible.length && <p>{tr('No matches')}</p>}
      <p>
        {tr(
          'A negative balance means overpayment. The workbook includes all results, exceptions and payment details.',
        )}
      </p>
    </section>
  )
}
function workbook(report: Report) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const worker = new Worker(new URL('./reconcile.worker.ts', import.meta.url), { type: 'module' })
    const finish = (bytes?: ArrayBuffer) => {
      clearTimeout(timer)
      worker.terminate()
      if (bytes) resolve(bytes)
      else reject(Error())
    }
    const timer = setTimeout(() => finish(), 60000)
    worker.onerror = () => finish()
    worker.onmessage = (e) => finish(e.data.bytes)
    worker.postMessage({ report, labels: Object.fromEntries(labels.map((k) => [k, tr(k)])) })
  })
}
export function Reconcile({ onActive }: { onActive: (v: boolean) => void }) {
  const [pair, set] = useState<(Source | undefined)[]>([])
  const [report, show] = useState<Report>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const out = useRef<HTMLDivElement>(null)
  const active = pair.some(Boolean)
  function update(next: (Source | undefined)[]) {
    set(next)
    show(undefined)
    fail('')
    onActive(next.some(Boolean))
  }
  async function open(files: FileList, index: number) {
    if (busy) return
    const file = files[0]
    if (
      files.length !== 1 ||
      !file ||
      !/\.(csv|xlsx)$/i.test(file.name) ||
      file.size > 10 * 1024 ** 2
    ) {
      fail(tr('Choose a CSV or XLSX file up to 10 MB.'))
      return
    }
    wait(true)
    try {
      const [book] = (await readFiles([file])) as { sheets: (Sheet & { error?: string })[] }[]
      const sheets = book.sheets.filter((s) => !s.error)
      if (!sheets.length) throw Error('No usable worksheets.')
      const next = pair.slice()
      next[index] = source(sheets, index === 1, file)
      update(next)
    } catch (e) {
      fail(errorText(e instanceof Error ? e.message : 'No usable worksheets.'))
    } finally {
      wait(false)
    }
  }
  const [a, b] = pair
  const inputs = useSource(
    () =>
      report && a && b && (a.file || b.file)
        ? sourceFiles([a.file, b.file].filter((x): x is File => !!x))
        : undefined,
    [report, a, b],
  )
  const access = useResultAccess(inputs, !a?.file && !b?.file, '', 0, async () =>
    report ? { file: new Blob([await workbook(report)]) } : undefined,
  )
  function run() {
    if (!a || !b) return
    try {
      const result = reconcile(a, b)
      fail('')
      show(result)
      requestAnimationFrame(() => out.current?.scrollIntoView({ block: 'start' }))
    } catch (e) {
      const parts = (e as Error).message.split('|')
      fail(
        parts.length === 3
          ? tr(parts[0]) + ' · ' + tr('Record') + ' ' + parts[1] + ' · ' + tr(parts[2])
          : tr(parts[0]),
      )
    }
  }
  async function download() {
    if (!a || !b || !report || busy) return
    wait(true)
    fail('')
    try {
      const bytes = await workbook(report)
      await save(
        'reconciliation.xlsx',
        bytes,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        access.identity,
      )
    } catch {
      fail(tr('Download failed. Try again.'))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="recon">
      <div className="reconPair">
        {sides.map((side, i) => (
          <Input
            key={side}
            data={pair[i]}
            incoming={i === 1}
            disabled={busy}
            change={(s) => {
              const next = pair.slice()
              next[i] = s
              update(next)
            }}
            open={(files) => open(files, i)}
          />
        ))}
      </div>
      {active && (
        <p>
          {tr(
            'Use plain amounts without thousands separators. Enter refunds as negative payments. Map currency on both sides for mixed currencies.',
          )}
        </p>
      )}
      <div className="reconBar">
        {active ? (
          <button className="link" disabled={busy} onClick={() => update([])}>
            {tr('Start over')}
          </button>
        ) : (
          <button
            className="link"
            disabled={busy}
            onClick={() =>
              update([source([exampleInvoices], false), source([examplePayments], true)])
            }
          >
            {tr('Try a sample')} <ArrowRight size={16} />
          </button>
        )}
        {busy && !report && <span role="status">{tr('Opening file…')}</span>}
        {active && !report && (
          <button className="btn" disabled={!a || !b || busy} onClick={run}>
            {tr('Match payments')} <ArrowRight />
          </button>
        )}
      </div>
      {error && (
        <p ref={toolAlert} role="alert" className="redError">
          {error}
        </p>
      )}
      <div ref={out} className="reconAnchor">
        {report &&
          (access.gate(
            <p>
              {report.entries.length} {tr('Rows')} · {tr('Limited preview')}
            </p>,
          ) || <Results report={report} download={download} busy={busy} />)}
      </div>
      {!active && (
        <div className="reconGuide">
          <h2>{tr('How to match payments to invoices')}</h2>
          <p>
            {tr(
              'Choose two spreadsheets and select the invoice number and amount columns. Review the balances before exporting to Excel.',
            )}
          </p>
          <p>
            {tr('Starting with PDFs?')}{' '}
            <a href={route('/invoice-to-excel')}>
              {translated('invoice-to-excel')?.name ?? 'Invoices to Excel'}
            </a>{' '}
            ·{' '}
            <a href={route('/bank-statement-to-excel')}>
              {translated('bank-statement-to-excel')?.name ?? 'Bank Statements to Excel'}
            </a>
          </p>
        </div>
      )}
    </div>
  )
}
