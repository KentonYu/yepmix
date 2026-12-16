import { useState } from 'react'
import { Check, Download, Search, X } from 'lucide-react'
import { Select, Field, Toggle } from './StudioFields'
import {
  algorithms,
  distances,
  methods,
  settings,
  usesScores,
  destinations,
  fieldRules,
  rowSpecific,
} from './duplicateOptions.js'
import { save } from './data.js'
import { tr, locale } from './i18n'

const fmt = (n) => n.toLocaleString(locale, { maximumFractionDigits: 2 })
const defaultView = { status: 'All groups', sort: 'Highest risk', query: '', page: 0, offset: 0 }
const saveCSV = (call, type, name) =>
  call({ type }, (blob) => save(name, blob, 'text/csv;charset=utf-8'))

export function MergeLog({ merge, call }) {
  if (!merge) return null
  return (
    <div className="stRow stMergeLog">
      <strong>
        {tr('Last merge')} · {fmt(merge.removed)} {tr('Rows removed')}
      </strong>
      <button className="stBtn" onClick={() => saveCSV(call, 'changes', 'yepmix-changes.csv')}>
        <Download size={15} />
        {tr('Download changes')} ({fmt(merge.changes)})
      </button>
    </div>
  )
}

export function ColumnRules({ step, reset }) {
  const multiple = step.rules.length > 1
  return (
    <div className="stRules">
      <small>
        {tr('Rules only affect matching. Blank or invalid keys are skipped unless allowed.')}
      </small>
      {step.rules.map((r, j) => {
        const change = (next) =>
          reset({ rules: step.rules.map((rule, i) => (i === j ? next : rule)) })
        return (
          <div key={r.key} className="stRow" role="group" aria-label={r.key}>
            <Select
              label={tr('Matching') + ' · ' + r.key}
              value={r.method}
              items={methods}
              set={(method) =>
                change({
                  key: r.key,
                  method,
                  ...(distances.includes(method) ? { minimum: '90' } : {}),
                })
              }
            />
            {distances.includes(r.method) && (
              <Field
                label={tr('Column minimum (%)') + ' · ' + r.key}
                type="number"
                min="50"
                max="100"
                step="1"
                value={r.minimum ?? ''}
                set={(minimum) => change({ ...r, minimum })}
              />
            )}
            {settings(r.method, multiple).map(([key, label]) => (
              <Toggle
                key={key}
                label={label}
                on={r[key]}
                set={(on) => change({ ...r, [key]: on })}
              />
            ))}
          </div>
        )
      })}
      {multiple && !usesScores({ ...step, partial: false }) && (
        <Toggle
          label="Use a combined score"
          on={step.partial}
          set={(partial) => reset({ partial })}
        />
      )}
      {step.rules.some((r) => distances.includes(r.method)) && (
        <small>
          {tr('Each column must meet its minimum (50–100%) before the combined score is checked.')}
        </small>
      )}
      {step.rules.some((r) => r.empty) && (
        <small>
          {tr(
            'One missing value scores 75%. Two missing values score 100%. Entirely blank rows are skipped.',
          )}
        </small>
      )}
      {step.rules.some((r) => r.method === 'Email') && (
        <small>{tr('Ignores plus aliases for all emails and dots in Gmail usernames.')}</small>
      )}
      {step.rules.some((r) => r.method === 'Checkbox') && (
        <small>{tr('Blank checkboxes count as unchecked.')}</small>
      )}
      {step.rules.some((r) => r.method === 'Double Metaphone') && (
        <small>{tr('Shared phonetic codes score 80%. Check these names before merging.')}</small>
      )}
    </div>
  )
}
function Group({ head, item, step, decide, run }) {
  const { id, dest, rows, result, pending, low, status, offset, count, links } = item
  const decision = step.decisions[id] ?? {}
  const merging = step.mode === 'Merge records'
  const choices = decision.picks ?? {}
  const pick = (j, row) => {
    const picks = { ...choices }
    if (picks[j] === row) delete picks[j]
    else picks[j] = row
    decide({ picks })
  }
  function exclude(row) {
    const decisions = { ...step.decisions }
    delete decisions[id]
    run({ omit: [...step.omit, row], decisions }, { offset: 0 })
  }
  return (
    <div className="stGroup">
      <div className="stRow stTitle">
        <strong>
          {tr('Group')} #{fmt(id + 1)} · {fmt(count)} {tr('rows')} · {fmt(item.score)}%
        </strong>
        <span className={'stTag ' + (status === 'Ready' ? 'isReady' : '')}>{tr(status)}</span>
        <button className="stBtn" onClick={() => decide({ skip: !decision.skip })}>
          {tr(decision.skip ? 'Restore group' : 'Skip group')}
        </button>
      </div>
      <details className="stMatch">
        <summary>{tr('Why matched')}</summary>
        {step.algorithm === 'Per column' ? (
          step.rules.map((r) => (
            <p key={r.key}>
              {[
                r.key,
                tr(r.method),
                ...(r.minimum !== undefined ? ['≥ ' + r.minimum + '%'] : []),
                ...settings(r.method, step.rules.length > 1)
                  .filter(([k]) => r[k])
                  .map(([, v]) => tr(v)),
              ].join(' · ')}
            </p>
          ))
        ) : (
          <p>
            {step.keys.join(' · ')} · {tr(step.algorithm)}
            {step.fold ? ' · ' + tr('Trim and ignore case') : ''}
          </p>
        )}
        {links.length > 0 && (
          <>
            <p>
              {tr(
                'Each link averages the selected columns. The weakest connecting link sets the group score.',
              )}
            </p>
            {links.map((e) => (
              <p key={e.to}>
                #{e.from + 1} ↔ #{e.to + 1} · {fmt(e.score)}% ·{' '}
                {e.scores.map((n, j) => step.keys[j] + ' ' + fmt(n) + '%').join(' · ')}
              </p>
            ))}
          </>
        )}
      </details>
      {low && (
        <div className="stRow">
          <small>{tr('Below the automatic threshold.')}</small>
          <button className="stBtn" onClick={() => decide({ confirm: true })}>
            {tr('Confirm match')}
          </button>
        </div>
      )}
      {decision.confirm && (
        <button className="stBtn" onClick={() => decide({ confirm: false })}>
          {tr('Undo confirmation')}
        </button>
      )}
      {dest == null && <p>{tr('Choose a destination row.')}</p>}
      {merging && (
        <p>
          {tr('Rules apply to all groups. Click a cell to keep that value in this group only.')}
        </p>
      )}
      {count > 10 && (
        <div className="stRow">
          <button
            className="stBtn"
            aria-label={tr('Previous page')}
            disabled={!offset}
            onClick={() => run({}, { offset: offset - 10 })}
          >
            ←
          </button>
          {offset + 1}–{offset + rows.length} / {count}
          <button
            className="stBtn"
            aria-label={tr('Next page')}
            disabled={offset + 10 >= count}
            onClick={() => run({}, { offset: offset + 10 })}
          >
            →
          </button>
        </div>
      )}
      <div className="tableWrap stMatchGrid">
        <table>
          <thead>
            <tr>
              <th>{tr('Column')}</th>
              {merging && <th>{tr('Conflict rule')}</th>}
              <th>{tr('Result')}</th>
              {rows.map((r) => (
                <th key={r.id}>
                  <div className="stRow">
                    <button
                      className="stBtn"
                      aria-pressed={r.id === dest}
                      aria-label={tr('Destination') + ' #' + (r.id + 1)}
                      onClick={() => decide({ dest: r.id })}
                    >
                      {r.id === dest && <Check size={13} />}#{r.id + 1}
                    </button>
                    <button
                      className="stBtn"
                      title={tr('Exclude row')}
                      aria-label={tr('Exclude row') + ' #' + (r.id + 1)}
                      onClick={() => exclude(r.id)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {head.map((name, j) => {
              const missing = pending.includes(j)
              const manual = Object.hasOwn(choices, j)
              return (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {merging && (
                    <td>
                      <Select
                        label={tr('Conflict rule') + ' · ' + name}
                        labels={Object.fromEntries(
                          fieldRules.map((v) => [v, v === 'Needs review' ? 'Ask on conflict' : v]),
                        )}
                        value={
                          Object.hasOwn(step.fields, name) ? step.fields[name] : 'Needs review'
                        }
                        set={(value) =>
                          run({ fields: { ...step.fields, [name]: value } }, { focus: id })
                        }
                      />
                    </td>
                  )}
                  <td className={missing ? 'stUnresolved' : 'stResolved'}>
                    {missing || dest == null ? tr('Needs review') : <bdi>{result[j] || '—'}</bdi>}
                    {manual && <small> · #{choices[j] + 1}</small>}
                  </td>
                  {rows.map((r) => (
                    <td key={r.id}>
                      {merging ? (
                        <button
                          className="stPick"
                          title={r.values[j]}
                          aria-pressed={choices[j] === r.id}
                          aria-label={name + ' #' + (r.id + 1)}
                          aria-description={r.values[j] || tr('Empty value')}
                          onClick={() => pick(j, r.id)}
                        >
                          <bdi>{r.values[j] || '—'}</bdi>
                        </button>
                      ) : (
                        <bdi>{r.values[j] || '—'}</bdi>
                      )}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <small>{tr('Excluding a row keeps it in the table and rechecks the group.')}</small>
    </div>
  )
}

function mapRules(keys, rules = []) {
  return keys.map((key) => {
    const current = rules.find((r) => r.key === key)
    if (!current) return { key, method: 'Exact' }
    const next = { ...current }
    if (keys.length === 1) delete next.empty
    return next
  })
}
export default function DuplicateReview({ head, action, call, apply }) {
  const keys = action.keys ?? [action.col]
  const [step, update] = useState({
    op: 'Review duplicates',
    col: action.col,
    keys,
    skip: action.skip,
    fold: action.fold,
    algorithm: 'Exact',
    rules: mapRules(keys),
    threshold: '80',
    auto: '95',
    destination: 'Most complete',
    mode: 'Merge records',
    dateColumn: head.find((h) => /date|updated|created|time/i.test(h)) ?? head[0],
    by: head[0],
    match: '',
    fields: {},
    decisions: {},
    omit: [],
  })
  const [result, show] = useState()
  const [view, move] = useState(defaultView)
  const [search, write] = useState('')
  const item = result?.item
  function run(options = {}, navigation = {}) {
    const next = { ...step, ...options },
      nextView = { ...view, ...navigation }
    call({ type: 'review', step: next, view: nextView }, (response) => {
      update(next)
      show(response)
      move({
        ...nextView,
        page: response.page,
        focus: undefined,
        offset: response.item?.offset ?? 0,
      })
    })
  }
  function decide(change) {
    const id = item.id
    run(
      { decisions: { ...step.decisions, [id]: { ...step.decisions[id], ...change } } },
      { focus: id },
    )
  }
  function reset(patch) {
    show(undefined)
    const rematch = [
      'algorithm',
      'threshold',
      'omit',
      'rules',
      'partial',
      'fold',
      'skip',
      'keys',
    ].some((k) => Object.hasOwn(patch, k))
    update({ ...step, ...patch, decisions: rematch ? {} : step.decisions })
    move(defaultView)
    write('')
  }
  const summary = result?.summary
  if (
    step.col !== action.col ||
    step.keys.length !== keys.length ||
    keys.some((k, i) => k !== step.keys[i])
  ) {
    reset({
      keys,
      col: action.col,
      rules: mapRules(keys, step.rules),
      partial: keys.length > 1 && step.partial,
      omit: [],
    })
  }
  const fuzzy = usesScores(step)
  const needsBy = ['Newest', 'Oldest', 'Highest', 'Lowest', 'Matching value'].includes(
    step.destination,
  )
  const merging = step.mode === 'Merge records'
  return (
    <>
      <div className="stLine">
        <Select
          label="Matching"
          items={algorithms}
          value={step.algorithm}
          set={(algorithm) => reset({ algorithm })}
        />
        {fuzzy && (
          <>
            <Field
              label="Include from (%)"
              type="number"
              min="1"
              max="100"
              value={step.threshold}
              set={(threshold) => reset({ threshold })}
            />
            <Field
              label="Automatic from (%)"
              type="number"
              min="1"
              max="100"
              value={step.auto}
              set={(auto) => reset({ auto })}
            />
          </>
        )}
        <Select
          label="Processing"
          items={['Merge records', 'Remove duplicates']}
          value={step.mode}
          set={(mode) => reset({ mode })}
        />
        <Select
          label="Destination"
          items={destinations}
          value={step.destination}
          set={(destination) => reset({ destination })}
        />
        {needsBy && (
          <Select label="Rank by" items={head} raw value={step.by} set={(by) => reset({ by })} />
        )}
        {step.destination === 'Matching value' && (
          <Field label="Value" value={step.match} set={(match) => reset({ match })} />
        )}
        {merging && Object.values(step.fields).some((r) => r === 'Newest' || r === 'Oldest') && (
          <Select
            label="Date column"
            items={head}
            raw
            value={step.dateColumn}
            set={(dateColumn) =>
              result ? run({ dateColumn }, { focus: item?.id }) : reset({ dateColumn })
            }
          />
        )}
      </div>
      {step.algorithm === 'Per column' ? (
        <ColumnRules {...{ step, reset }} />
      ) : (
        <div className="stRow">
          <Toggle label="Trim and ignore case" on={step.fold} set={(fold) => reset({ fold })} />
          <Toggle label="Skip blanks" on={step.skip} set={(skip) => reset({ skip })} />
        </div>
      )}
      {fuzzy && <small>{tr('Fuzzy matching · 1,500 rows · 128 characters per key')}</small>}
      {step.omit.length > 0 && (
        <div className="stRow">
          <button className="stBtn" onClick={() => reset({ omit: [] })}>
            {tr('Restore excluded rows')} ({step.omit.length})
          </button>
        </div>
      )}
      {!result ? (
        <div className="stRow">
          <button className="btn" disabled={!keys.length} onClick={() => run()}>
            <Search size={16} />
            {tr('Find duplicates')}
          </button>
          <small>{tr('Review matches before changing any rows.')}</small>
        </div>
      ) : (
        <>
          <div className="stRow stStats" role="status">
            <strong>
              {fmt(summary.groups)} {tr(summary.groups === 1 ? 'group' : 'groups')} ·{' '}
              {fmt(summary.matched)} {tr('rows')}
            </strong>
            <span>
              {tr('Ready')} <b>{fmt(summary.ready)}</b>
            </span>
            <span>
              {tr('Needs review')} <b>{fmt(summary.review)}</b>
            </span>
            <span>
              {tr('Skipped')} <b>{fmt(summary.skipped)}</b>
            </span>
          </div>
          {summary.groups > 0 && (
            <>
              <div className="stLine">
                <Select
                  label="Status"
                  value={view.status}
                  items={['All groups', 'Ready', 'Needs review', 'Skipped']}
                  set={(status) => run({}, { status, page: 0, offset: 0 })}
                />
                <Select
                  label="Sort groups"
                  value={view.sort}
                  items={['Highest risk', 'Largest groups', 'Row order']}
                  set={(sort) => run({}, { sort, page: 0, offset: 0 })}
                />
                <form
                  className="stSearch"
                  onSubmit={(e) => {
                    e.preventDefault()
                    run({}, { query: search, page: 0, offset: 0 })
                  }}
                >
                  <input
                    type="search"
                    placeholder={tr('Search groups')}
                    aria-label={tr('Search groups')}
                    value={search}
                    onChange={(e) => write(e.target.value)}
                  />
                  <button aria-label={tr('Search groups')}>
                    <Search size={16} />
                  </button>
                </form>
                <button
                  className="stBtn"
                  disabled={!view.page}
                  aria-label={tr('Previous group')}
                  onClick={() => run({}, { page: view.page - 1, offset: 0 })}
                >
                  ←
                </button>
                <span>
                  {result.total ? view.page + 1 : 0} / {result.total}
                </span>
                <button
                  className="stBtn"
                  disabled={view.page + 1 >= result.total}
                  aria-label={tr('Next group')}
                  onClick={() => run({}, { page: view.page + 1, offset: 0 })}
                >
                  →
                </button>
              </div>
              {item ? (
                <Group {...{ head, item, step, decide, run }} />
              ) : (
                <p>{tr('No matching groups. Try a different search.')}</p>
              )}
              <div className="stRow">
                <button
                  className="stBtn"
                  onClick={() => saveCSV(call, 'groups', 'yepmix-duplicate-groups.csv')}
                >
                  <Download size={16} />
                  {tr('Download groups')}
                </button>
                <button className="btn" disabled={!summary.ready} onClick={() => apply(step)}>
                  <Check size={16} />
                  {tr('Apply ready groups')} ({summary.ready})
                </button>
                <small>
                  {tr('Rows to remove')} · {fmt(summary.removed)}
                </small>
              </div>
              <small>
                {tr(
                  'Applies to every ready group, including those hidden by search. Groups needing review and skipped groups stay unchanged.',
                )}
              </small>
              {rowSpecific(step) && (
                <small>
                  {tr('Manual decisions are tied to these rows and cannot be saved as steps.')}
                </small>
              )}
            </>
          )}
        </>
      )}
    </>
  )
}
