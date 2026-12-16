import { useState } from 'react'
import { tr, locale } from './i18n'
import { Patch, Select, Toggle, Field } from './StudioFields'
import { save, uniqueName } from './data.js'
import { Download } from 'lucide-react'

const fmt = (n) => n.toLocaleString(locale)
const targets = [
  'Number',
  'Date only',
  'Date and time',
  'Checkbox',
  'Number to text',
  'Date to text',
]
export default function ConvertValues({ data, action, selected, call, apply }) {
  const { head, scope } = data,
    { op, col } = action
  const [opts, set] = useState({
    target: 'Number',
    decimal: 'Dot',
    input: 'Date formats',
    formats: 'ISO',
    format: 'dd/MM/yyyy',
    unit: 'Auto',
    checked: 'yes, true, 1',
    unchecked: '',
  })
  const [dest, write] = useState(col)
  const [name, rename] = useState('')
  const [replace, overwrite] = useState(false)
  const [clear, erase] = useState(false)
  const [preview, show] = useState(null)
  const count = selected.length || data.total
  const partial = !!(selected.length || scope.query || scope.filter)
  const create = partial || !replace
  const { target, decimal, spaceGroup, group, input, formats, unit, format, checked, unchecked } =
    opts
  const destination = create ? name || uniqueName(head, col + ' · ' + tr(target)) : dest
  const step = {
    op,
    col,
    target,
    ...(target === 'Number'
      ? { decimal, spaceGroup }
      : target === 'Number to text'
        ? { decimal, group }
        : target === 'Checkbox'
          ? { checked, unchecked }
          : {
              input,
              ...(input === 'Date formats' ? { formats } : { unit }),
              ...(target === 'Date to text' ? { format } : {}),
            }),
    create,
    destination,
    clear: !create && clear,
    scope: selected.length ? { ids: selected } : scope,
  }
  const key = JSON.stringify(step)
  const result = preview?.key === key ? preview.output : null
  const props = { state: opts, set }
  const invalid = create && (!destination.trim() || head.includes(destination))
  return (
    <>
      <div className="stRuleBlock">
        <div className="stLine">
          <Patch {...props} prop="target" label="Convert to" items={targets} />
          {target.startsWith('Number') ? (
            <>
              <Patch
                {...props}
                label="Decimal separator"
                prop="decimal"
                labels={{ Dot: 'Dot (1,234.56)', Comma: 'Comma (1.234,56)' }}
              />
              {target === 'Number' ? (
                <Toggle
                  label="Group digits separated by spaces"
                  on={opts.spaceGroup}
                  set={(spaceGroup) => set({ ...opts, spaceGroup })}
                />
              ) : (
                <Toggle
                  label="Thousands separator"
                  on={opts.group}
                  set={(group) => set({ ...opts, group })}
                />
              )}
            </>
          ) : target === 'Checkbox' ? (
            <>
              <Patch {...props} prop="checked" label="Checked values" maxLength={4096} />
              <Patch
                {...props}
                prop="unchecked"
                label="Unchecked values"
                maxLength={4096}
                placeholder="no, false, 0"
              />
            </>
          ) : (
            <>
              <Patch
                {...props}
                prop="input"
                label="Input"
                items={['Date formats', 'Unix timestamp']}
              />
              {opts.input === 'Date formats' ? (
                <label className="stField">
                  <span>{tr('Input formats')}</span>
                  <textarea
                    maxLength={1810}
                    value={opts.formats}
                    onChange={(e) => set({ ...opts, formats: e.target.value })}
                  />
                </label>
              ) : (
                <Patch
                  {...props}
                  prop="unit"
                  label="Unit"
                  items={['Auto', 'Seconds', 'Milliseconds']}
                />
              )}
              {target === 'Date to text' && (
                <Patch {...props} label="Output format" prop="format" maxLength={180} />
              )}
            </>
          )}
        </div>
        {target === 'Number' && <small>{tr('Only the first number in each cell is used.')}</small>}
        {target === 'Checkbox' && (
          <small>
            {tr(
              'Separate values with commas. Case and outer spaces are ignored. Unmatched values stay blank in new columns.',
            )}
          </small>
        )}
        {target.startsWith('Date') && (
          <small>
            {tr(
              opts.input === 'Date formats'
                ? 'Enter up to 10 formats, one per line. The first match wins. Times use UTC.'
                : 'Check the timestamp unit. Small values default to seconds. Times use UTC.',
            )}{' '}
            {opts.input === 'Date formats' && (
              <code>ISO · M/d/yyyy · dd/MM/yyyy HH:mm:ss · MMMM d, yyyy · yyyy-MM-dd h:mm a</code>
            )}
          </small>
        )}
      </div>
      <div className="stLine">
        {!partial && <Toggle label="Write to existing column" on={replace} set={overwrite} />}
        {create ? (
          <Field
            label="New column"
            value={name}
            placeholder={destination}
            maxLength={200}
            set={rename}
          />
        ) : (
          <>
            <Select label="Destination column" value={dest} raw items={head} set={write} />
            <Toggle label="Clear unmatched values" on={clear} set={erase} />
          </>
        )}
      </div>
      {partial && <small>{tr('Use a new column for a subset of rows.')}</small>}
      {!create && (
        <small>
          {tr('Valid results replace existing cells. Blank inputs keep the previous value.')}
        </small>
      )}
      {invalid && (
        <small className="stError">{tr('Use distinct destinations and new column names.')}</small>
      )}
      <div className="stRow">
        <strong>
          {tr(selected.length ? 'Selected rows' : partial ? 'Matching rows' : 'All rows')} ·{' '}
          {fmt(count)}
        </strong>
        <button
          className="stBtn"
          disabled={!count || invalid}
          onClick={() => call({ type: 'previewEdit', step }, (output) => show({ key, output }))}
        >
          {tr('Preview changes')}
        </button>
      </div>
      {result && (
        <>
          <div className="stRow stStats" role="status">
            {Object.entries({
              converted: 'Converted',
              failed: 'Unmatched',
              blank: 'Blank inputs',
              changed: 'Rows to update',
            }).map(([k, label]) => (
              <span key={k}>
                {tr(label)} <b>{fmt(result[k])}</b>
              </span>
            ))}
          </div>
          <div className="tableWrap stBulkPreview">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>{!create && dest === col ? tr('Before') : col}</th>
                  {!create && dest !== col && <th>{tr('Before')}</th>}
                  <th>{!create && dest === col ? tr('After') : destination}</th>
                  <th>{tr('Result')}</th>
                </tr>
              </thead>
              <tbody>
                {result.examples.map((x) => (
                  <tr key={x.id}>
                    <th>{x.id}</th>
                    <td>{x.raw}</td>
                    {!create && dest !== col && <td>{x.before}</td>}
                    <td>{x.after}</td>
                    <td>{tr(x.failed ? 'Unmatched' : x.blank ? 'Blank' : 'Converted')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.examples.some((x) => x.shortened) && (
            <small>{tr('Preview limited to 1,000 characters per cell.')}</small>
          )}
          <div className="stRow">
            <button
              className="btn"
              disabled={!result.converted && !result.changed}
              onClick={() => apply(step)}
            >
              {tr('Apply conversion')}
            </button>
            {result.report && (
              <button
                className="stBtn"
                onClick={() =>
                  save('yepmix-unmatched.csv', result.report, 'text/csv;charset=utf-8')
                }
              >
                <Download size={14} />
                {tr('Download unmatched values')}
              </button>
            )}
          </div>
        </>
      )}
    </>
  )
}
