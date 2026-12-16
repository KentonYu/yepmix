import { useState } from 'react'
import { ArrowRight, Download, Search, X } from 'lucide-react'
import { tr, locale } from './i18n'
import { Select, Field, Toggle } from './StudioFields'
import { ColumnRules } from './DuplicateReview.jsx'
import { usesScores, settings } from './duplicateOptions.js'
import { mapping } from './crossSettings.js'
import { save } from './data.js'

const initial = {
  page: 0,
  offset: 0,
  choices: {},
  mode: 'manual',
  target: 0,
  query: '',
  pending: false,
}
const names = (tables) => tables.map((t, i) => i + 1 + '. ' + t.name)
const label = (tables, r) => names(tables)[r.file] + ' #' + r.number
const fmt = (n) => n.toLocaleString(locale, { maximumFractionDigits: 2 })
const reports = {
  matched: 'Matched records',
  review: 'Needs review',
  unmatched: 'Unmatched records',
  pairs: 'Match crosswalk',
  details: 'Detailed groups',
  clean: 'Clean copy',
  changes: 'Download changes',
}

function Setup({ tables, step, reset, run }) {
  const invalid = step.maps.some((m) => m.includes('') || new Set(m).size !== m.length)
  const keys = step.keys
  function select(key, on) {
    reset(mapping(tables, on ? [...keys, key] : keys.filter((k) => k !== key), step))
  }
  return (
    <>
      <strong>{tr('Match columns')}</strong>
      <small>
        {tr('Choose keys in the first file. Check the suggested columns in each other file.')}
      </small>
      <div className="stRow">
        {tables[0].head.map((k) => (
          <label className="stToggle" key={k}>
            <input
              type="checkbox"
              checked={keys.includes(k)}
              onChange={(e) => select(k, e.target.checked)}
            />
            {k}
          </label>
        ))}
      </div>
      {keys.length > 0 && (
        <>
          {tables.map(
            (t, i) =>
              i > 0 && (
                <div className="stLine" key={i}>
                  <strong>{names(tables)[i]}</strong>
                  {keys.map((key, j) => (
                    <Select
                      key={key}
                      raw
                      label={tr('File') + ' ' + (i + 1) + ' · ' + key}
                      items={t.head}
                      placeholder="Choose a column"
                      value={step.maps[i][j]}
                      set={(name) =>
                        reset({
                          maps: step.maps.map((m, f) =>
                            f !== i ? m : m.map((h, k) => (k === j ? name : h)),
                          ),
                        })
                      }
                    />
                  ))}
                </div>
              ),
          )}
          {invalid && (
            <small className="stError">
              {tr('Map each key to a different column in every file.')}
            </small>
          )}
          <ColumnRules step={step} reset={reset} />
          {usesScores(step) && (
            <div className="stLine">
              <Field
                type="number"
                min="1"
                max="100"
                label="Include from (%)"
                value={step.threshold}
                set={(threshold) => reset({ threshold })}
              />
              <Field
                type="number"
                min="1"
                max="100"
                label="Automatic from (%)"
                value={step.auto}
                set={(auto) => reset({ auto })}
              />
              <small>{tr('Fuzzy matching · 1,500 rows · 128 characters per key')}</small>
            </div>
          )}
        </>
      )}
      <div className="stRow">
        <button className="btn" disabled={!keys.length || invalid} onClick={run}>
          <Search size={16} />
          {tr('Find overlaps')}
        </button>
        <small>{tr('Only groups spanning different files are shown.')}</small>
      </div>
    </>
  )
}

function Inspect({ tables, step, item, choice, decide, exclude, move, draft, edit }) {
  const [field, setField] = useState(0)
  const target = draft && tables[draft.file]
  function keep(r) {
    setField(0)
    edit({ ...r, values: choice?.dest === r.id ? choice.values : r.values })
  }
  function replace(value) {
    edit({ ...draft, values: draft.values.map((x, j) => (j === field ? value : x)) })
  }
  return (
    <section className="stGroup">
      <div className="stRow stTitle">
        <strong>
          {tr('Group')} #{item.id + 1} · {fmt(item.score)}% · {fmt(item.count)} {tr('rows')}
        </strong>
        <span className={'stTag ' + (item.status === 'Ready' ? 'isReady' : '')}>
          {tr(choice?.type === 'merge' ? 'Manual merge' : item.status)}
        </span>
        {draft ? null : choice ? (
          <button className="stBtn" onClick={() => decide(null)}>
            {tr('Undo')}
          </button>
        ) : (
          <>
            {item.low && (
              <button className="stBtn" onClick={() => decide({ type: 'confirm' })}>
                {tr('Confirm match')}
              </button>
            )}
            <button className="stBtn" onClick={() => decide({ type: 'skip' })}>
              {tr('Skip group')}
            </button>
          </>
        )}
      </div>
      <details className="stMatch">
        <summary>{tr('Why matched')}</summary>
        {step.rules.map((r, j) => (
          <p key={r.key}>
            {[
              step.maps.map((m) => m[j]).join(' ↔ '),
              tr(r.method),
              ...(r.minimum !== undefined ? ['≥ ' + r.minimum + '%'] : []),
              ...settings(r.method, step.keys.length > 1)
                .filter(([k]) => r[k])
                .map(([, v]) => tr(v)),
            ].join(' · ')}
          </p>
        ))}
        {item.links.length > 0 && (
          <>
            <p>
              {tr(
                'Each link averages the selected columns. The weakest connecting link sets the group score.',
              )}
            </p>
            {item.links.map((edge, i) => (
              <p key={i}>
                {label(tables, edge.from)} ↔ {label(tables, edge.to)} · {fmt(edge.score)}% ·{' '}
                {edge.scores.map((s, j) => step.keys[j] + ' ' + fmt(s) + '%').join(' · ')}
              </p>
            ))}
          </>
        )}
      </details>
      {choice?.type === 'merge' && (
        <small>
          {tr('Destination')} · {label(tables, choice)} · {choice.values.join(' · ')}
        </small>
      )}
      {draft && (
        <div className="stBox stDraft">
          <strong>
            {tr('Destination')} · {label(tables, draft)}
          </strong>
          <small>
            {tr(
              'Pick a destination column, then click a value below or type a replacement. Other rows in this group will be removed from the copies.',
            )}
          </small>
          <Select
            label="Column"
            items={target.head}
            raw
            value={target.head[field]}
            set={(v) => setField(target.head.indexOf(v))}
          />
          <textarea
            aria-label={tr('Value')}
            value={draft.values[field]}
            onChange={(e) => replace(e.target.value)}
          />
          <div className="stRow">
            <button
              className="btn"
              onClick={() => {
                decide({
                  type: 'merge',
                  dest: draft.id,
                  file: draft.file,
                  number: draft.number,
                  values: draft.values,
                })
                edit(null)
              }}
            >
              {tr('Save merge')}
            </button>
            <button className="stBtn" onClick={() => edit(null)}>
              {tr('Cancel')}
            </button>
          </div>
        </div>
      )}
      {item.count > 8 && (
        <div className="stRow">
          <button
            className="stBtn"
            disabled={!item.offset}
            aria-label={tr('Previous page')}
            onClick={() => move(item.offset - 8)}
          >
            ←
          </button>
          {item.offset + 1}–{item.offset + item.rows.length} / {item.count}
          <button
            className="stBtn"
            disabled={item.offset + 8 >= item.count}
            aria-label={tr('Next page')}
            onClick={() => move(item.offset + 8)}
          >
            →
          </button>
        </div>
      )}
      {item.rows.map((r) => (
        <div className="stMember" key={r.id}>
          <div className="stRow stTitle">
            <strong>{label(tables, r)}</strong>
            {!draft && (
              <>
                <button
                  className="stBtn"
                  aria-label={tr('Merge here') + ' · ' + label(tables, r)}
                  onClick={() => keep(r)}
                >
                  {tr('Merge here')}
                </button>
                <button
                  className="stBtn"
                  aria-label={tr('Exclude row') + ' · ' + label(tables, r)}
                  title={tr('Exclude row')}
                  onClick={() => exclude(r.id)}
                >
                  <X size={14} />
                </button>
              </>
            )}
          </div>
          <div className="stValues">
            {r.values.map((v, j) => (
              <div key={j}>
                <small>{tables[r.file].head[j]}</small>
                {draft ? (
                  <button className="stPick" onClick={() => replace(v)}>
                    {v || '—'}
                  </button>
                ) : (
                  <bdi>{v || '—'}</bdi>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}

function Files({ tables, state, view, call, change, step }) {
  const [source, setSource] = useState(0)
  const labels = names(tables)
  const counts = { ...view.files[source], details: view.rows }
  function download(kind, file = source) {
    call({ type: 'crossCSV', state, kind, source: file }, (blob) =>
      save(
        'yepmix-' + kind + (kind === 'details' ? '' : '-' + (file + 1)) + '.csv',
        blob,
        'text/csv;charset=utf-8',
      ),
    )
  }
  const button = (kind, count, i = source) => (
    <button
      className="stBtn"
      key={kind}
      disabled={count === 0 && kind !== 'clean'}
      onClick={() => download(kind, i)}
    >
      <Download size={14} />
      {tr(reports[kind])} ({fmt(count)})
    </button>
  )
  const [show, setShow] = useState(false)
  const signature = JSON.stringify([state.mode, state.target, state.choices, step.omit])
  return (
    <>
      <div className="stGroup">
        <h2>{tr('Result files')}</h2>
        <Select
          label="Source file"
          raw
          items={labels}
          value={labels[source]}
          set={(v) => setSource(labels.indexOf(v))}
        />
        <div className="stRow">
          {['matched', 'review', 'unmatched', 'pairs'].map((kind) => button(kind, counts[kind]))}
        </div>
        <small>
          {tr('The crosswalk lists every pair. Skipped groups are included in the review file.')}
        </small>
        <div className="stRow">
          {button('details', counts.details)}
          <small>{tr('All files')}</small>
        </div>
      </div>
      <div className="stGroup">
        <h2>{tr('Clean copies')}</h2>
        <div className="stLine">
          <Select
            label="Processing"
            labels={{
              manual: 'Manual merges only',
              remove: 'Remove matches from',
              keep: 'Keep matches only in',
            }}
            value={state.mode}
            set={(mode) => change({ mode })}
          />
          {state.mode !== 'manual' && (
            <Select
              label="File"
              raw
              items={labels}
              value={labels[state.target]}
              set={(v) => change({ target: labels.indexOf(v) })}
            />
          )}
        </div>
        <small>
          {tr(
            'Automatic removal only affects ready groups containing the chosen file. Manual merges take priority. Other fields may be lost.',
          )}
        </small>
        <div className="stRow">
          <strong>
            {tr('Rows removed')} · {fmt(view.removed)}
          </strong>
          <strong>
            {tr('Rows updated')} · {fmt(view.updated)}
          </strong>
          <button className="btn" disabled={!view.removed} onClick={() => setShow(signature)}>
            {tr('Prepare copies')}
            <ArrowRight size={15} />
          </button>
        </div>
        {show === signature && (
          <>
            <small>
              {tr(
                'Your original files stay unchanged. Download each copy and its change log separately.',
              )}
            </small>
            {view.files.map((stats, i) => (
              <div key={i} className="stRow stTitle" role="group" aria-label={labels[i]}>
                <strong>{labels[i]}</strong>
                {button('clean', stats.clean, i)}
                {button('changes', stats.changes, i)}
              </div>
            ))}
          </>
        )}
      </div>
    </>
  )
}

export default function CrossMatch({ tables, sheets, call }) {
  const [step, setStep] = useState(() => mapping(tables, [tables[0].head[0]]))
  const [view, show] = useState()
  const [draft, edit] = useState()
  const [state, setState] = useState(initial)
  const [text, write] = useState('')
  const reset = (patch) => setStep({ ...step, ...patch })
  function send(next, opts) {
    call(
      opts
        ? { type: 'cross', step: opts, sheets, state: next }
        : { type: 'crossView', state: next },
      (out) => {
        if (opts) setStep(opts)
        setState({ ...next, page: out.page, offset: out.item?.offset ?? 0 })
        show(out)
      },
    )
  }
  const change = (patch) => send({ ...state, ...patch })
  if (!view) return <Setup {...{ tables, step, reset }} run={() => send(initial, step)} />
  const { item } = view
  function decide(choice, id) {
    const choices = { ...state.choices }
    if (choice) choices[item.id] = choice
    else delete choices[item.id]
    if (id != null) send({ ...state, offset: 0, choices }, { ...step, omit: [...step.omit, id] })
    else change({ choices })
  }
  return (
    <>
      <div className="stFileResults" hidden={!!draft}>
        <div className="stRow stTitle">
          <strong>{step.rules.map((r) => r.key + ' · ' + tr(r.method)).join(' / ')}</strong>
          <button
            className="stBtn"
            onClick={() => {
              reset({ omit: [] })
              show(null)
              write('')
            }}
          >
            {tr('Edit matching rules')}
          </button>
          {step.omit.length > 0 && (
            <button
              className="stBtn"
              onClick={() => {
                send(initial, { ...step, omit: [] })
                write('')
              }}
            >
              {tr('Restore excluded rows')} ({step.omit.length})
            </button>
          )}
        </div>
        <small>{tr('Editing rules or restoring all rows resets review decisions.')}</small>
        <div className="stRow stStats" role="status">
          <strong>
            {fmt(view.total)} {tr(view.total === 1 ? 'group' : 'groups')} · {fmt(view.rows)}{' '}
            {tr('rows')}
          </strong>
          <span>
            {tr('Ready')} <b>{fmt(view.ready)}</b>
          </span>
          <span>
            {tr('Needs review')} <b>{fmt(view.total - view.ready)}</b>
          </span>
        </div>
      </div>
      {view.total > 0 && (
        <>
          {!draft && (
            <div className="stRow">
              <div className="stSearch">
                <input
                  type="search"
                  value={text}
                  aria-label={tr('Search groups')}
                  placeholder={tr('Search groups')}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') change({ query: text, page: 0, offset: 0 })
                  }}
                />
                <button
                  aria-label={tr('Search groups')}
                  onClick={() => change({ query: text, page: 0, offset: 0 })}
                >
                  <Search size={15} />
                </button>
              </div>
              <Toggle
                label="Needs review"
                on={state.pending}
                set={(pending) => change({ pending, page: 0, offset: 0 })}
              />
              <button
                className="stBtn"
                disabled={!view.page}
                onClick={() => change({ page: view.page - 1, offset: 0 })}
              >
                {tr('Previous group')}
              </button>
              {view.visible ? view.page + 1 : 0} / {view.visible}
              <button
                className="stBtn"
                disabled={view.page + 1 >= view.visible}
                onClick={() => change({ page: view.page + 1, offset: 0 })}
              >
                {tr('Next group')}
              </button>
            </div>
          )}
          {item && (
            <Inspect
              key={item.id}
              {...{ item, tables, step, draft, edit }}
              choice={state.choices[item.id]}
              decide={(choice) => decide(choice)}
              exclude={(id) => decide(null, id)}
              move={(offset) => change({ offset })}
            />
          )}
        </>
      )}
      <div className="stFileResults" hidden={!!draft}>
        <Files {...{ tables, state, view, call, change, step }} />
      </div>
    </>
  )
}
