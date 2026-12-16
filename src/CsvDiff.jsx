import { useState } from 'react'
import {
  ArrowRight,
  Copy,
  Download,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ArrowLeftRight,
} from 'lucide-react'
import { tr, locale } from './i18n'
import { Dropdown } from './Dropdown'
import { Patch, Toggle } from './StudioFields'
import { save } from './data.js'
import { joins, reports, filters, suggestDiff } from './diffSettings.js'

const fmt = (n) => n.toLocaleString(locale)
const delimiters = { ',': ', CSV', ';': ';', '\t': 'Tab', '|': '|', ':': ':' }
const number = (x) => (x == null ? '—' : '#' + (x + 1))

function Setup({ a, b, opts, set, compare }) {
  const { columns, keys, full } = opts
  const mapped = columns.filter(Boolean)
  const valid =
    mapped.length &&
    new Set(mapped).size === mapped.length &&
    (full || (keys.length && keys.every((k) => columns[a.indexOf(k)])))
  const skipped = a.length + b.length - 2 * mapped.length
  const paired = a.filter((_, i) => columns[i])
  const toggleKey = (h, on) =>
    set({ ...opts, keys: on ? [...keys, h] : keys.filter((x) => x !== h) })
  return (
    <>
      <div className="stLine">
        <Patch state={opts} set={set} prop="join" label="Rows to include" items={joins} />
        <Toggle label="Match entire rows" on={full} set={(full) => set({ ...opts, full })} />
      </div>
      <small>
        {tr(
          opts.join === joins[0]
            ? 'Include both files, even when a row has no match.'
            : opts.join === joins[1]
              ? 'Keep every original row and its match.'
              : 'Keep only rows found in both files.',
        )}
      </small>
      {full ? (
        <small>
          {tr('Rows must match in every mapped field. Edits appear as a removal and an addition.')}
        </small>
      ) : (
        <div className="stRuleBlock">
          <strong>{tr('Key columns')}</strong>
          <div className="stRow stDiffKeys">
            {paired.map((h) => (
              <label className="stToggle" key={h}>
                <input
                  type="checkbox"
                  checked={keys.includes(h)}
                  onChange={(e) => toggleKey(h, e.target.checked)}
                />
                {h}
              </label>
            ))}
          </div>
          <small>{tr('Choose one or more columns that together identify each row.')}</small>
        </div>
      )}
      <details className="stDiffMap" open={skipped > 0 || undefined}>
        <summary>
          {tr('Column mapping')} · {mapped.length}
          {skipped > 0 ? ' · ' + tr('Unmapped') + ' ' + skipped : ''}
          <ChevronDown size={16} />
        </summary>
        <div className="stDiffFields">
          <div>
            <strong>{tr('Original')}</strong>
            <strong>{tr('Updated')}</strong>
          </div>
          {a.map((name, i) => (
            <div key={name}>
              <span>{name}</span>
              <Dropdown
                label={tr('Updated') + ' · ' + name}
                value={columns[i]}
                options={[
                  { value: '', label: tr('Skip column') },
                  ...b.map((h) => ({
                    value: h,
                    label: h,
                    disabled: h !== columns[i] && mapped.includes(h),
                  })),
                ]}
                onChange={(v) =>
                  set({
                    ...opts,
                    columns: columns.map((x, j) => (i === j ? v : x)),
                    keys: v ? (!mapped.length ? [name] : keys) : keys.filter((k) => k !== name),
                  })
                }
              />
            </div>
          ))}
        </div>
        {b.some((h) => !mapped.includes(h)) && (
          <small>
            {tr('Unmapped')} · {tr('Updated')} · {b.filter((h) => !mapped.includes(h)).join(', ')}
          </small>
        )}
      </details>
      {skipped > 0 && (
        <small>
          {tr('Unmapped columns appear in the full report but do not affect matching.')}
        </small>
      )}
      <div className="stRow">
        {[
          ['trim', 'Trim spaces'],
          ['fold', 'Ignore case'],
          ['nulls', 'Treat blanks, null and N/A as equal'],
        ].map(([k, label]) => (
          <Toggle key={k} label={label} on={opts[k]} set={(v) => set({ ...opts, [k]: v })} />
        ))}
      </div>
      <div className="stRow">
        <button className="btn" disabled={!valid} onClick={compare}>
          {tr('Compare')}
          <ArrowRight size={16} />
        </button>
      </div>
    </>
  )
}
function FieldPair({ a, b, pair }) {
  const [i, j, before, after, changed] = pair
  const name = i < 0 ? b[j] : j < 0 || a[i] === b[j] ? a[i] : a[i] + ' → ' + b[j]
  const value = (v) => (v == null ? '—' : v === '' ? <em>{tr('Empty')}</em> : v)
  return (
    <div className={'stDiffPair' + (changed ? ' stDiffChanged' : '')}>
      <span>
        {name}
        {(i < 0 || j < 0) && <small> · {tr('Unmapped')}</small>}
      </span>
      <span>{value(before)}</span>
      <span>{value(after)}</span>
    </div>
  )
}
function Row({ row, a, b }) {
  const [more, show] = useState(false)
  const changed = row.values.filter((p) => p[4])
  const short = changed.length ? changed : row.values.slice(0, 3)
  return (
    <article className="stDiffRow">
      <div className="stRow">
        <b className={'stDiffState stDiff' + row.status}>{tr(row.status)}</b>
        {row.key && <strong>{row.key}</strong>}
        <small>
          {tr('Original')} {number(row.l)} → {tr('Updated')} {number(row.r)}
        </small>
        {short.length < row.values.length && (
          <button className="stLink" aria-expanded={more} onClick={() => show(!more)}>
            {tr(more ? 'Show less' : 'All columns')}
          </button>
        )}
      </div>
      <div className="stDiffPair stDiffHeading">
        <span>{tr('Column')}</span>
        <span>{tr('Original')}</span>
        <span>{tr('Updated')}</span>
      </div>
      {(more ? row.values : short).map((pair) => (
        <FieldPair key={pair[0] + ':' + pair[1]} {...{ a, b, pair }} />
      ))}
    </article>
  )
}
export default function CsvDiff({ tables, view, configure, call, clear }) {
  const [swapped, swap] = useState(view.reverse ?? false)
  const [a, b] = (swapped ? [tables[1], tables[0]] : tables).map((t) => t.head)
  const [opts, change] = useState(() => view.comparison ?? suggestDiff(a, b))
  const [result, show] = useState()
  const [output, format] = useState(view.output ?? { report: reports[0], delimiter: ',' })
  const [message, tell] = useState(''),
    [manual, write] = useState('')
  const sheets = view.sheets
  function reset() {
    clear()
    tell('')
    write('')
  }
  function set(next) {
    reset()
    change(next)
  }
  function run(filter = 'Differences', page = 0) {
    reset()
    call({ type: 'diff', opts, sheets, reverse: swapped, filter, page }, show)
  }
  if (!result)
    return (
      <>
        <div className="stRow stDiffFiles">
          <span>
            {tr('Original')} · {tables[+swapped].name}
            <small>
              {' '}
              · {fmt(tables[+swapped].count)} {tr('Rows')}
            </small>
          </span>
          <button
            className="stBtn"
            onClick={() => {
              swap(!swapped)
              set({
                ...opts,
                columns: b.map((h) => a[opts.columns.indexOf(h)] ?? ''),
                keys: opts.keys.map((h) => opts.columns[a.indexOf(h)]),
              })
            }}
          >
            <ArrowLeftRight size={15} />
            {tr('Swap files')}
          </button>
          <span>
            {tr('Updated')} · {tables[+!swapped].name}
            <small>
              {' '}
              · {fmt(tables[+!swapped].count)} {tr('Rows')}
            </small>
          </span>
        </div>
        <Setup {...{ a, b, opts, set }} compare={() => run()} />
      </>
    )
  const { page, total, filter, counts, all, rows } = result
  const pages = Math.ceil(total / 10)
  const selection = { ...output, filter }
  function navigate(filter, page = 0) {
    reset()
    call({ type: 'diffPage', filter, page }, show)
  }
  function download(copy) {
    reset()
    call({ type: 'diffCsv', output: selection }, async (blob) => {
      if (!copy) {
        save('yepmix-diff.csv', blob, 'text/csv;charset=utf-8')
        return
      }
      if (blob.size > 5 * 1024 * 1024) {
        tell(tr('Use Download for reports larger than 5 MiB.'))
        return
      }
      const text = await blob.text()
      try {
        await navigator.clipboard.writeText(text)
        tell(tr('Copied'))
      } catch {
        write(text)
      }
    })
  }
  function edit() {
    const next = { ...view, comparison: opts, output: selection, reverse: swapped }
    configure(next)
    call({ type: 'start', view: next, col: 'Status' })
  }
  return (
    <section className="stGridView stDiffReview">
      <div className="stRow stTitle">
        <h2>{tr('Comparison')}</h2>
        <button
          className="stBtn"
          onClick={() => {
            reset()
            show(null)
          }}
        >
          <ArrowLeft size={16} />
          {tr('Edit comparison')}
        </button>
      </div>
      <small>
        {tr(opts.join)} · {opts.full ? tr('Match entire rows') : opts.keys.join(' + ')} ·{' '}
        {tables[+swapped].name} → {tables[+!swapped].name}
      </small>
      <div className="stRow stDiffFilters">
        {filters.map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => navigate(f)}>
            {tr(f)}{' '}
            <b>
              {fmt(
                f === 'All rows' ? all : f === 'Differences' ? all - counts.Unchanged : counts[f],
              )}
            </b>
          </button>
        ))}
      </div>
      <div className="stLine">
        <Patch
          state={output}
          set={(v) => {
            reset()
            format(v)
          }}
          prop="report"
          label="Report"
          items={reports}
        />
        <Patch
          state={output}
          set={(v) => {
            reset()
            format(v)
          }}
          prop="delimiter"
          label="Output delimiter"
          labels={delimiters}
        />
        <button className="btn" disabled={!total} onClick={() => download(false)}>
          <Download size={16} />
          {tr('Download')}
        </button>
        <button className="stBtn" disabled={!total} onClick={() => download(true)}>
          <Copy size={15} />
          {tr('Copy CSV')}
        </button>
        <button className="stBtn" disabled={!total} onClick={edit}>
          {tr('Edit report')}
        </button>
      </div>
      <small>
        {tr('The report includes every page of the selected filter.')} {tr('Rows')} · {fmt(total)}
      </small>
      {message && <small role="status">{message}</small>}
      {manual && (
        <textarea
          readOnly
          aria-label={tr('Copy manually')}
          value={manual}
          onFocus={(e) => e.target.select()}
        />
      )}
      {total === 0 && <small>{tr('No rows match this filter.')}</small>}
      {pages > 1 && (
        <div className="stRow">
          <button
            className="stBtn"
            aria-label={tr('Previous page')}
            disabled={!page}
            onClick={() => navigate(filter, page - 1)}
          >
            <ArrowLeft size={16} />
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button
            className="stBtn"
            aria-label={tr('Next page')}
            disabled={page + 1 >= pages}
            onClick={() => navigate(filter, page + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {rows.map((row) => (
        <Row key={row.l + ':' + row.r} {...{ a, b, row }} />
      ))}
    </section>
  )
}
