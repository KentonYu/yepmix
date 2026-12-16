import { useState } from 'react'
import { ArrowRight, Download, Plus, X } from 'lucide-react'
import { Field, Select, Toggle } from './StudioFields'
import { Dropdown } from './Dropdown'
import { suggestion } from './crossSettings.js'
import { tr, locale } from './i18n'
import { save } from './data.js'

const fmt = (n) => n.toLocaleString(locale)
const modes = {
  fill: 'Fill empty fields',
  replace: 'Replace with non-empty values',
  skip: 'Skip existing records',
}
const csv = (call, request, name) =>
  call(request, (blob) => save(name, blob, 'text/csv;charset=utf-8'))

export function UpdateLog({ info, call }) {
  if (!info) return null
  return (
    <div className="stRow stMergeLog">
      <strong>
        {tr('Rows updated')} · {fmt(info.updated)}　{tr('Added rows')} · {fmt(info.added)}
      </strong>
      <button
        className="stBtn"
        onClick={() => csv(call, { type: 'updateLog' }, 'yepmix-update-log.csv')}
      >
        <Download size={14} />
        {tr('Download changes')}
      </button>
    </div>
  )
}
function initial(tables, base) {
  const dest = tables[base].head,
    input = tables[1 - base].head
  const left = dest.find((k) => /^(id|sku|email|code)$/i.test(k)) ?? dest[0]
  return {
    base,
    mode: 'fill',
    insert: false,
    trim: false,
    fold: false,
    keys: [{ left, right: suggestion(left, input) }],
    fields: input.map((from) => ({ from, to: from, create: !dest.includes(from) })),
  }
}

export default function UpdateFile({ tables, sheets, call }) {
  const [opts, set] = useState(() => initial(tables, 0))
  const [plan, show] = useState()
  const { base, keys, fields } = opts
  const dest = tables[base],
    incoming = tables[1 - base]
  const labels = tables.map((t, i) => i + 1 + '. ' + t.name)
  const free = dest.head.filter((h) => !keys.some((k) => k.left === h))
  const remaining = incoming.head.filter((h) => !keys.some((k) => k.right === h))
  const active = fields.filter((f) => remaining.includes(f.from) && !f.skip)
  const step = {
    ...opts,
    op: 'Update from file',
    fields: active.map(({ from, to, create }) => ({ from, to, create })),
  }
  const request = { type: 'previewUpdate', step, sheets }
  const patch = (changes) => {
    show(null)
    set({ ...opts, ...changes })
  }
  function setKey(i, pair) {
    patch({ keys: keys.map((k, j) => (j === i ? pair : k)) })
  }
  function mapField(field, next) {
    patch({ fields: fields.map((f) => (f === field ? { ...f, ...next } : f)) })
  }
  const wrong =
    keys.some((k) => !k.right) ||
    new Set(keys.map((k) => k.right)).size !== keys.length ||
    new Set(keys.map((k) => k.left)).size !== keys.length
  const invalid =
    active.some((f) =>
      f.create ? !f.to.trim() || dest.head.includes(f.to) : !free.includes(f.to),
    ) || new Set(active.map((f) => f.to)).size !== active.length
  const summary = plan?.summary
  function start(apply) {
    call({
      type: 'start',
      view: { sheets, updateBase: base },
      col: dest.head[0],
      update: apply ? step : undefined,
    })
  }
  return (
    <>
      <div className="stLine">
        <Select
          label="Base file"
          items={labels}
          raw
          value={labels[base]}
          set={(name) => patch(initial(tables, labels.indexOf(name)))}
        />
        <div className="stField">
          <span>{tr('Update file')}</span>
          <strong>{labels[1 - base]}</strong>
        </div>
      </div>
      <div className="stRuleBlock">
        <strong>{tr('Match by unique ID')}</strong>
        {keys.map((k, i) => (
          <div key={i} className="stLine">
            <Select
              label="Base key"
              items={dest.head}
              raw
              value={k.left}
              set={(left) => setKey(i, { left, right: suggestion(left, incoming.head) })}
            />
            <Select
              label="Update key"
              items={incoming.head}
              raw
              placeholder="Choose a column"
              value={k.right}
              set={(right) => setKey(i, { ...k, right })}
            />
            {keys.length > 1 && (
              <button
                className="stBtn"
                aria-label={tr('Remove key')}
                onClick={() => patch({ keys: keys.filter((_, j) => i !== j) })}
              >
                <X size={15} />
              </button>
            )}
          </div>
        ))}
        <div className="stRow">
          <button
            className="stLink"
            disabled={!free.length || !remaining.length}
            onClick={() =>
              patch({ keys: [...keys, { left: free[0], right: suggestion(free[0], remaining) }] })
            }
          >
            <Plus size={14} />
            {tr('Add key')}
          </button>
          <Toggle label="Trim spaces" on={opts.trim} set={(trim) => patch({ trim })} />
          <Toggle label="Ignore case" on={opts.fold} set={(fold) => patch({ fold })} />
        </div>
        {wrong && <small>{tr('Map each key to a different column in every file.')}</small>}
      </div>
      <div className="stLine">
        <Select
          label="For matching rows"
          labels={modes}
          value={opts.mode}
          set={(mode) => patch({ mode })}
        />
        <Toggle label="Add unmatched rows" on={opts.insert} set={(insert) => patch({ insert })} />
      </div>
      <small>{tr('Blank update cells keep existing values. New rows are off by default.')}</small>
      <div className="stUpdateFields">
        {fields
          .filter((f) => remaining.includes(f.from))
          .map((f) => {
            const label = tr('Destination column') + ' · ' + f.from
            return (
              <div className="stLine" key={f.from}>
                <div className="stField">
                  <span>{label}</span>
                  <Dropdown
                    label={label}
                    value={f.skip ? 'skip' : f.create ? 'new' : String(dest.head.indexOf(f.to))}
                    options={[
                      { label: tr('Skip column'), value: 'skip' },
                      { label: tr('New column'), value: 'new' },
                      ...free.map((h) => ({ label: h, value: String(dest.head.indexOf(h)) })),
                    ]}
                    onChange={(value) =>
                      mapField(f, {
                        skip: value === 'skip',
                        create: value === 'new',
                        to: value === 'new' ? f.from : (dest.head[Number(value)] ?? ''),
                      })
                    }
                  />
                </div>
                {!f.skip && f.create && (
                  <Field
                    label="Column name"
                    value={f.to}
                    maxLength={200}
                    set={(to) => mapField(f, { to })}
                  />
                )}
              </div>
            )
          })}
      </div>
      {invalid && (
        <small className="stError">{tr('Use distinct destinations and new column names.')}</small>
      )}
      <div className="stRow">
        <button className="btn" disabled={wrong || invalid} onClick={() => call(request, show)}>
          {tr('Preview changes')}
        </button>
        <button className="stLink" onClick={() => start(false)}>
          {tr('Open base without updates')}
        </button>
      </div>
      {plan?.count > 0 && (
        <>
          <div className="stRow">
            <strong>
              {tr('Use a unique ID without empty values.')} ({fmt(plan.count)})
            </strong>
            <button
              className="stBtn"
              onClick={() => csv(call, { ...request, report: true }, 'yepmix-key-issues.csv')}
            >
              <Download size={14} />
              {tr('Download key issues')}
            </button>
          </div>
          <div className="tableWrap stBulkPreview">
            <table>
              <thead>
                <tr>
                  <th>{tr('File')}</th>
                  <th>#</th>
                  <th>{tr('Issue')}</th>
                  {keys.map((k) => (
                    <th key={k.left}>{k.left}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plan.issues.map(([file, row, issue, ...rest], i) => (
                  <tr key={i}>
                    <td>{file}</td>
                    <td>{row}</td>
                    <td>{tr(issue)}</td>
                    {rest.map((v, j) => (
                      <td key={j}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {summary && (
        <>
          <div className="stRow stStats" role="status">
            {Object.entries({
              matched: 'Matched records',
              updated: 'Rows to update',
              added: 'Added rows',
              ignored: 'Skipped',
              unchanged: 'Unchanged',
              empty: 'Preserved cells',
            }).map(([k, label]) => (
              <span key={k}>
                {tr(label)} <b>{fmt(summary[k])}</b>
              </span>
            ))}
            <span>
              {tr('New columns')} <b>{plan.extra}</b>
            </span>
          </div>
          {plan.examples.length > 0 && (
            <div className="tableWrap stBulkPreview">
              <table>
                <thead>
                  <tr>
                    <th>{tr('Update file')} #</th>
                    <th>{tr('Result')} #</th>
                    <th>{tr('Column')}</th>
                    <th>{tr('Before')}</th>
                    <th>{tr('After')}</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.examples.map((x, i) => (
                    <tr key={i}>
                      <td>{x.id}</td>
                      <td>
                        {x.insert ? '+ ' : ''}
                        {x.at}
                      </td>
                      <td>{x.column}</td>
                      <td>{x.before}</td>
                      <td>{x.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {plan.examples.some((x) => x.shortened) && (
            <small>{tr('Preview limited to 1,000 characters per cell.')}</small>
          )}
          <div className="stRow">
            <button
              className="btn"
              disabled={!(summary.updated + summary.added + plan.extra)}
              onClick={() => start(true)}
            >
              {tr('Apply update')}
              <ArrowRight size={15} />
            </button>
            <button
              className="stBtn"
              onClick={() => csv(call, { ...request, report: true }, 'yepmix-update-preview.csv')}
            >
              <Download size={14} />
              {tr('Download changes')}
            </button>
          </div>
        </>
      )}
    </>
  )
}
