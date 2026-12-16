import { useState } from 'react'
import { Plus, X, ArrowUp, ArrowDown } from 'lucide-react'
import { uniqueName } from './data.js'
import { tr } from './i18n'
import { Select, Toggle, Field } from './StudioFields'

const delimiters = {
  Space: ' ',
  Comma: ',',
  Semicolon: ';',
  Dot: '.',
  Tab: '\t',
  'New line': '\n',
  'No separator': '',
}
const extractors = [
  'Extract emails',
  'Extract links',
  'Email domain',
  'Website domain',
  'Mentions',
  'Hashtags',
]
function Destination({ field, head, join, update, target }) {
  const { name, mode } = target
  return (
    <div className="stLine stTarget">
      <div className="stField">
        <span>{field.name}</span>
        <small>
          {tr('Filled')} · {field.count}
        </small>
      </div>
      {!join && (
        <Select
          label="Destination column"
          value={mode}
          labels={{
            new: 'New column',
            ...(head.length ? { existing: 'Existing column' } : {}),
            skip: 'Skip column',
          }}
          set={(mode) => update({ mode, name: mode === 'existing' ? '' : field.name })}
        />
      )}
      {mode === 'new' && (
        <Field
          label="Column name"
          maxLength={240}
          value={name}
          set={(name) => update({ mode, name })}
        />
      )}
      {mode === 'existing' && (
        <Select
          label="Existing column"
          placeholder="Choose a column"
          raw
          items={head}
          value={name}
          set={(name) => update({ mode, name })}
        />
      )}
    </div>
  )
}
export default function TextColumns({ data, action, selected, call, apply }) {
  const { op, col } = action,
    { head, scope } = data
  const join = op === 'Join columns',
    split = op === 'Split into columns'
  const available = head.filter((h) => h !== col)
  const [more, setMore] = useState(available.slice(0, 1))
  const [delimiter, pick] = useState('Space'),
    [literal, type] = useState('')
  const [separators, divide] = useState([action.value || ','])
  const [distinct, byTerm] = useState(false),
    [dedupe, unique] = useState(false)
  const [extract, choose] = useState(extractors[0])
  const [plan, show] = useState(),
    [targets, map] = useState([])
  const count = selected.length || data.total
  const step = {
    op,
    col,
    textPlan: true,
    scope: selected.length ? { ids: selected } : scope,
    ...(join
      ? {
          sources: [col, ...more],
          separator: delimiter === 'Custom' ? literal : delimiters[delimiter],
          dedupe,
        }
      : split
        ? { separators, distinct }
        : { extract }),
  }
  const key = JSON.stringify(step)
  const result = key === plan?.key ? plan.result : null
  function preview() {
    show(null)
    call({ type: 'previewEdit', step }, (result) => {
      show({ key, result })
      map(
        result.fields.map((f) => ({
          key: f.key,
          mode: 'new',
          name:
            !join && !split ? uniqueName(head, col.slice(0, 120) + ' · ' + tr(extract)) : f.name,
        })),
      )
    })
  }
  function move(i, delta) {
    const next = more.slice()
    next.splice(i + delta, 0, ...next.splice(i, 1))
    setMore(next)
  }
  const writing = targets.filter((t) => t.mode !== 'skip')
  const valid =
    writing.length &&
    writing.every((t) => t.name.trim() && (t.mode !== 'new' || !head.includes(t.name))) &&
    new Set(writing.map((t) => t.name)).size === writing.length
  const tooWide = head.length + writing.filter((t) => t.mode === 'new').length > 100
  const unused = available.filter((c) => !more.includes(c))
  const ready = count > 0 && (join ? more.length > 0 : !split || separators.every(Boolean))
  return (
    <div className="stRuleBlock stTextPlan">
      {join ? (
        <>
          <div className="stLine">
            {more.map((name, i) => (
              <div className="stTextSource" key={i}>
                <Select
                  label={i === 0 ? 'Second column' : 'Source column'}
                  value={name}
                  items={available.filter((x) => x === name || unused.includes(x))}
                  raw
                  set={(v) => setMore(more.map((c, j) => (j === i ? v : c)))}
                />
                {more.length > 1 && (
                  <>
                    <button
                      className="stMini"
                      disabled={!i}
                      aria-label={tr('Move up') + ' · ' + name}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      className="stMini"
                      disabled={i === more.length - 1}
                      aria-label={tr('Move down') + ' · ' + name}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={16} />
                    </button>
                    <button
                      className="stMini"
                      aria-label={tr('Remove column') + ' · ' + name}
                      onClick={() => setMore(more.filter((x) => x !== name))}
                    >
                      <X size={16} />
                    </button>
                  </>
                )}
              </div>
            ))}
            <button
              className="stBtn"
              disabled={!unused.length}
              onClick={() => setMore([...more, unused[0]])}
            >
              <Plus size={14} />
              {tr('Add source column')}
            </button>
          </div>
          <div className="stLine">
            <Select
              label="Separator"
              value={delimiter}
              items={[...Object.keys(delimiters), 'Custom']}
              set={pick}
            />
            {delimiter === 'Custom' && (
              <Field label="Custom" value={literal} set={type} maxLength={128} />
            )}
            <Toggle label="Remove repeated values" on={dedupe} set={unique} />
          </div>
          <small>
            {tr(
              more.length
                ? 'Empty cells are skipped. Source columns stay unchanged.'
                : 'Choose a table with at least two columns.',
            )}
          </small>
        </>
      ) : split ? (
        <>
          <div className="stLine">
            {separators.map((s, i) => (
              <div className="stTextSource" key={i}>
                <Field
                  label={s === '\t' ? 'Tab' : 'Separator'}
                  value={s}
                  set={(v) => divide(separators.map((x, j) => (j === i ? v : x)))}
                  maxLength={64}
                />
                {separators.length > 1 && (
                  <button
                    className="stMini"
                    aria-label={tr('Remove field') + ' ' + (i + 1)}
                    onClick={() => divide(separators.filter((x, j) => j !== i))}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            ))}
            <button
              className="stBtn"
              disabled={separators.length >= 12}
              onClick={() => divide([...separators, ''])}
            >
              <Plus size={14} />
              {tr('Add separator')}
            </button>
            <button
              className="stBtn"
              disabled={separators.includes('\t') || separators.length >= 12}
              onClick={() => divide([...separators.filter(Boolean), '\t'])}
            >
              {tr('Tab')}
            </button>
          </div>
          <Toggle label="One column per distinct term" on={distinct} set={byTerm} />
          <small>
            {tr('Spaces around each part are trimmed. The source column stays unchanged.')}
          </small>
        </>
      ) : (
        <Select label="Extract" value={extract} items={extractors} set={choose} />
      )}
      <div className="stRow">
        <button className="stBtn" disabled={!ready} onClick={preview}>
          {tr('Preview changes')}
        </button>
        <small>
          {tr(
            selected.length
              ? 'Selected rows'
              : scope.filter || scope.query
                ? 'Matching rows'
                : 'All rows',
          )}{' '}
          · {count}
        </small>
      </div>
      {result && (
        <>
          {split && (
            <div className="stRow">
              <strong>{tr('Parts per row')}</strong>
              {result.distribution.map(([parts, rows]) => (
                <span key={parts}>
                  <b>{parts}</b> → {tr('Rows')} · {rows}
                </span>
              ))}
            </div>
          )}
          {result.fields.length ? (
            <div className="tableWrap stBulkPreview">
              <table>
                <thead>
                  <tr>
                    <th>{tr('Record')}</th>
                    <th>{tr('Source column')}</th>
                    {result.fields.map((f, i) => (
                      <th key={f.key}>{targets[i].name || f.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.samples.map(({ id, source, pairs }) => {
                    const cells = new Map(pairs)
                    return (
                      <tr key={id}>
                        <td data-label={tr('Record')}>{id + 1}</td>
                        <td data-label={tr('Source column')}>{source}</td>
                        {result.fields.map((f, i) => (
                          <td key={f.key} data-label={targets[i].name || f.name}>
                            {cells.get(f.key) || '—'}
                          </td>
                        ))}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <small>{tr('No matches')}</small>
          )}
          {result.fields.map((field, i) => (
            <Destination
              key={field.key}
              field={field}
              head={available}
              join={join}
              target={targets[i]}
              update={(patch) =>
                map(targets.map((t, j) => (j === i ? { key: t.key, ...patch } : t)))
              }
            />
          ))}
          {writing.some((t) => t.mode === 'existing') && (
            <small>{tr('Only nonempty results replace existing values.')}</small>
          )}
          {tooWide ? (
            <small>{tr('Use up to 100 columns and 2 million cells.')}</small>
          ) : !valid && result.fields.length > 0 ? (
            <small>{tr('Check columns')}</small>
          ) : null}
          <div className="stRow">
            <button
              className="btn"
              disabled={!valid || tooWide}
              onClick={() => apply({ ...step, targets })}
            >
              {tr('Apply')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
