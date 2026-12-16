import { useState } from 'react'
import { tr, locale } from './i18n'
import { Field, Select, Toggle, Patch } from './StudioFields'
import { actions, math, casing } from './editOptions.js'

const fmt = (n) => n.toLocaleString(locale)
function Replacement({ head, options, set }) {
  const props = { state: options, set }
  const { columns, regex } = options
  return (
    <>
      <div className="stLine">
        <Patch {...props} label="Find" prop="value" maxLength={1024} />
        <Patch {...props} label="Replace with" prop="other" maxLength={4096} />
      </div>
      <div className="stRow">
        {['regex', 'sensitive', ...(!regex ? ['whole', 'accent'] : [])].map((k) => (
          <Toggle
            key={k}
            label={
              {
                regex: 'Regular expression',
                sensitive: 'Case sensitive',
                whole: 'Whole words',
                accent: 'Ignore accents',
              }[k]
            }
            on={options[k]}
            set={(v) => set({ ...options, [k]: v })}
          />
        ))}
      </div>
      {regex && (
        <small>{tr('Use a pattern without slashes. Use $1 or $<name> for captured text.')}</small>
      )}
      <div className="stRow">
        <Toggle
          label="All columns"
          on={columns.length === head.length}
          set={(all) => set({ ...options, columns: all ? head : [] })}
        />
        {head.map((col) => (
          <label key={col} className="stToggle">
            <input
              type="checkbox"
              checked={columns.includes(col)}
              onChange={(e) =>
                set({
                  ...options,
                  columns: e.target.checked ? [...columns, col] : columns.filter((k) => k !== col),
                })
              }
            />
            {col}
          </label>
        ))}
      </div>
    </>
  )
}
function Editor({ options, set }) {
  const { action } = options
  const props = { state: options, set }
  const toggle = (label, k) => (
    <Toggle label={label} on={options[k]} set={(v) => set({ ...options, [k]: v })} />
  )
  return (
    <>
      <div className="stLine">
        <Select
          label="Operation"
          items={actions}
          value={action}
          set={(action) => set({ ...options, action, value: '' })}
        />
        {['Set value', 'Add prefix', 'Add suffix', 'Math operation'].includes(action) && (
          <Patch {...props} prop="value" label="Value" maxLength={4096} />
        )}
        {action === 'Math operation' && (
          <>
            <Patch {...props} prop="math" label="Operator" items={math} />
            {options.math === 'Divide' && (
              <>
                <Patch
                  {...props}
                  prop="places"
                  label="Decimal places"
                  type="number"
                  min="0"
                  max="30"
                />
                {toggle('Divide by cell value', 'reverse')}
              </>
            )}
          </>
        )}
        {action === 'Truncate' && (
          <>
            <Field
              label="Max length"
              type="number"
              min="0"
              value={options.value}
              set={(value) => set({ ...options, value })}
            />
            {toggle('Keep whole words', 'word')}
            {toggle('Add ellipsis', 'dots')}
          </>
        )}
        {action === 'Remove symbols' && toggle('Keep punctuation', 'punctuation')}
        {action === 'Clean spaces' && toggle('Remove all spaces', 'allSpaces')}
        {action === 'Change case' && (
          <Patch {...props} prop="casing" label="Letter case" items={casing} />
        )}
      </div>
      {action === 'Set value' && (
        <small>{tr('Enter a fixed value or insert a column with {{Column name}}.')}</small>
      )}
    </>
  )
}
export default function BulkEdit({ data, action, selected, call, apply }) {
  const { head, scope } = data
  const { col, op } = action
  const find = op === 'Find and replace'
  const [options, set] = useState(() =>
    find
      ? { columns: [col], value: '', other: '', regex: false, sensitive: false }
      : { action: 'Set value', value: '', math: 'Add', places: '2', casing: 'Uppercase' },
  )
  const [preview, show] = useState()
  const step = { op, col, ...options, scope: selected.length ? { ids: selected } : scope }
  const key = JSON.stringify(step)
  const result = preview?.key === key ? preview.out : null
  const count = selected.length || data.total
  const target = selected.length
    ? 'Selected rows'
    : scope.query || scope.filter
      ? 'Matching rows'
      : 'All rows'
  return (
    <>
      {find ? <Replacement {...{ head, options, set }} /> : <Editor {...{ options, set }} />}
      <div className="stRow">
        <strong>
          {tr(target)} · {fmt(count)}
        </strong>
        <button
          className="stBtn"
          disabled={!count || (find && (!options.value || !options.columns.length))}
          onClick={() => call({ type: 'previewEdit', step }, (out) => show({ key, out }))}
        >
          {tr('Preview changes')}
        </button>
      </div>
      {!result && (
        <small>
          {tr(
            'Checked rows take priority over search and filters. Preview before applying changes.',
          )}
        </small>
      )}
      {result && (
        <>
          <div className="stRow stStats" role="status">
            <strong>
              {tr('Rows to update')} · {fmt(result.changed)}
            </strong>
            {find && (
              <>
                <span>
                  {tr('Occurrences')} · {fmt(result.hits)}
                </span>
                <span>
                  {tr('Matching rows')} · {fmt(result.matched)}
                </span>
              </>
            )}
            {result.skipped > 0 && (
              <span>
                {tr('Skipped invalid numbers or division by zero')} · {fmt(result.skipped)}
              </span>
            )}
          </div>
          {find && (
            <small>
              {options.columns.map((k, j) => k + ' · ' + fmt(result.counts[j])).join(' / ')}
            </small>
          )}
          {result.examples.length > 0 && (
            <div className="tableWrap stBulkPreview">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tr('Column')}</th>
                    <th>{tr('Before')}</th>
                    <th>{tr('After')}</th>
                  </tr>
                </thead>
                <tbody>
                  {result.examples.map((x, i) => (
                    <tr key={i}>
                      <th>{x.row}</th>
                      <td>{x.col}</td>
                      <td>{x.before}</td>
                      <td>{x.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.examples.some((x) => x.shortened) && (
            <small>{tr('Preview limited to 1,000 characters per cell.')}</small>
          )}
          <div className="stRow">
            <button className="btn" disabled={!result.changed} onClick={() => apply(step)}>
              {tr(find ? 'Replace all' : 'Apply')} ({fmt(result.changed)})
            </button>
          </div>
        </>
      )}
    </>
  )
}
