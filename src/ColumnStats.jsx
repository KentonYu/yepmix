import { toolAlert } from './usage'
import { useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'
import { tr, locale } from './i18n'
import { Field, Select, Toggle } from './StudioFields'
import { visible } from './columnTypes.js'
import Papa from 'papaparse'

function Breakdown({ items }) {
  const [page, turn] = useState(0)
  const [manual, show] = useState(''),
    [copied, done] = useState(false)
  const pages = Math.ceil(items.length / 20)
  async function copy(counts) {
    const values = counts ? items : [items.map(([v]) => v).filter(Boolean)]
    const text = Papa.unparse(values, {
      delimiter: counts ? '\t' : ',',
      escapeFormulae: /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/,
    })
    try {
      await navigator.clipboard.writeText(text)
      show('')
      done(true)
    } catch {
      done(false)
      show(text)
    }
  }
  return (
    <>
      <div className="stRow">
        <button className="stBtn" onClick={() => copy(true)}>
          <Copy size={14} />
          {tr('Copy values and counts')}
        </button>
        <button className="stBtn" disabled={!items.some(([v]) => v)} onClick={() => copy(false)}>
          {tr('Copy comma-separated values')}
        </button>
        {copied && <small role="status">{tr('Copied')}</small>}
      </div>
      {manual && (
        <textarea
          readOnly
          aria-label={tr('Copy manually')}
          value={manual}
          onFocus={(e) => e.target.select()}
        />
      )}
      <div className="stFrequencies">
        <table>
          <thead>
            <tr>
              <th>{tr('Value')}</th>
              <th>{tr('Occurrences')}</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(page * 20, page * 20 + 20).map(([value, n]) => (
              <tr key={value}>
                <td>{value || <em>{tr('Empty')}</em>}</td>
                <td>{n.toLocaleString(locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="stRow">
          <button className="stBtn" disabled={!page} onClick={() => turn(page - 1)}>
            {tr('Previous page')}
          </button>
          <span>
            {page + 1} / {pages}
          </span>
          <button className="stBtn" disabled={page + 1 >= pages} onClick={() => turn(page + 1)}>
            {tr('Next page')}
          </button>
        </div>
      )}
    </>
  )
}
export default function ColumnStats({ data, selected, call, col }) {
  const columns = data.head.filter((_, j) => visible(data, j))
  const [options, set] = useState({
    col: columns.includes(col) ? col : columns[0],
    separator: '',
    sensitive: true,
  })
  const [result, display] = useState()
  const [error, fail] = useState('')
  const scope = selected.length
    ? 'Selected rows'
    : data.scope.filter || data.query
      ? 'Matching rows'
      : 'All rows'
  const n = selected.length || data.total
  const current = result?.ids === selected && result?.time === data.scope.asOf ? result : null
  function edit(patch) {
    set({ ...options, ...patch })
    display(null)
    fail('')
  }
  function calculate() {
    display(null)
    fail('')
    call(
      { type: 'columnStats', ...options, ids: selected },
      (out) => display({ ...out, ids: selected, time: data.scope.asOf }),
      fail,
    )
  }
  return (
    <div className="stRuleBlock">
      <div className="stRow stStats">
        <strong>
          {scope === 'All rows' ? data.statsCol : tr(scope) + ' · ' + n.toLocaleString(locale)}
        </strong>
        {scope === 'All rows' &&
          Object.entries(data.stats).map(([key, value]) => (
            <span key={key}>
              {tr(key)} <b>{Number(value.toPrecision(12))}</b>
            </span>
          ))}
      </div>
      <details className="stCalc">
        <summary>
          {tr('Column statistics')}
          <ChevronDown size={16} />
        </summary>
        <div className="stRuleBlock">
          <div className="stLine">
            <Select
              label="Analyze column"
              items={columns}
              value={options.col}
              raw
              set={(col) => edit({ col })}
            />
            <Field
              label="Split values by"
              value={options.separator}
              maxLength={64}
              placeholder={tr('Keep whole cells')}
              set={(separator) => edit({ separator })}
            />
            <Toggle
              label="Case sensitive"
              on={options.sensitive}
              set={(sensitive) => edit({ sensitive })}
            />
            <button className="stBtn" disabled={!n} onClick={calculate}>
              {tr('Calculate')}
            </button>
          </div>
          <small>
            {tr(scope)} · {n.toLocaleString(locale)}
          </small>
          {error && <small ref={toolAlert} role="alert">{error}</small>}
          {current && (
            <>
              <div className="stRow stStats" aria-live="polite">
                {Object.entries(current.stats).map(([key, value]) => (
                  <span key={key}>
                    {tr(key)} <b>{value}</b>
                  </span>
                ))}
              </div>
              {current.stats.Distinct > current.items.length && (
                <small>{tr('Only the 10,000 most frequent values are shown and copied.')}</small>
              )}
              <Breakdown items={current.items} />
            </>
          )}
        </div>
      </details>
    </div>
  )
}
