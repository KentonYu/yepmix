import { toolAlert } from './usage'
import { useState } from 'react'
import { Download, Plus, X } from 'lucide-react'
import { tr } from './i18n'
import { Field, Select, Toggle } from './StudioFields'
import {
  condition,
  group,
  newFilter,
  tests,
  noValue,
  dateTests,
  numberTests,
  listTests,
  units,
} from './editOptions.js'
import { save } from './data.js'

const modes = { AND: 'All (AND)', OR: 'Any (OR)' }
const change = (a, i, v) => a.map((x, j) => (j === i ? v : x))
const drop = (a, i) => a.filter((_, j) => j !== i)
function Rule({ head, r, set, remove }) {
  const relative = r.test.endsWith('relative')
  const numeric = numberTests.includes(r.test)
  const date = dateTests.includes(r.test)
  return (
    <div className="stLine">
      <Select label="Column" raw items={head} value={r.col} set={(col) => set({ ...r, col })} />
      <Select
        label="Condition"
        items={tests}
        value={r.test}
        set={(test) => set({ ...r, test, value: '', direction: 'Last', unit: 'Days' })}
      />
      {relative && (
        <Select
          label="Direction"
          items={['Last', 'Next']}
          value={r.direction}
          set={(direction) => set({ ...r, direction })}
        />
      )}
      {!noValue.includes(r.test) && (
        <Field
          label="Value"
          type={relative ? 'number' : 'text'}
          maxLength={4096}
          value={r.value}
          placeholder={
            listTests.includes(r.test)
              ? 'France, Germany'
              : date && !relative
                ? '2026-05-31T12:00Z'
                : r.test === 'Regular expression'
                  ? '^ABC-\\d+$'
                  : ''
          }
          set={(value) => set({ ...r, value })}
        />
      )}
      {relative && (
        <Select label="Unit" items={units} value={r.unit} set={(unit) => set({ ...r, unit })} />
      )}
      {!date && !numeric && !noValue.includes(r.test) && (
        <Toggle label="Ignore case" on={r.fold} set={(fold) => set({ ...r, fold })} />
      )}
      {remove && (
        <button className="stBtn" aria-label={tr('Remove condition')} onClick={remove}>
          <X size={15} />
        </button>
      )}
    </div>
  )
}
export default function Filters({ data, action, call, apply, saved, store }) {
  const { head, scope, query } = data
  const [filter, set] = useState(() => scope.filter ?? newFilter(action.col))
  const [name, write] = useState('')
  const [active, open] = useState('')
  const [error, fail] = useState('')
  const validName = name.trim()
  const selected = saved.find((f) => f.name === active)
  const show = (f) => call({ type: 'show', refresh: true, filter: f, query })
  const patch = (i, g) => set({ ...filter, groups: change(filter.groups, i, g) })
  const canSave = validName && !saved.some((s) => s.name === validName && s !== selected)
  const current = JSON.stringify(scope.filter) === JSON.stringify(filter)
  function load(record) {
    if (!record) {
      set(newFilter(action.col))
      write('')
      open('')
      return
    }
    write(record.name)
    open(record.name)
    set(record.filter)
    fail('')
  }
  function remember() {
    const record = { name: validName, filter }
    store(selected ? saved.map((f) => (f === selected ? record : f)) : [...saved, record])
    load(record)
  }
  function importFilter() {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = async () => {
      try {
        const file = input.files[0]
        if (!file || file.size > 1024 ** 2) throw Error()
        const { name, filter: f } = JSON.parse(await file.text())
        if (
          typeof name !== 'string' ||
          !name.trim() ||
          name.length > 80 ||
          !['AND', 'OR'].includes(f.mode) ||
          !Array.isArray(f.groups) ||
          !f.groups.length ||
          f.groups.length > 50
        )
          throw Error()
        let count = 0
        const groups = f.groups.map((g) => {
          if (!['AND', 'OR'].includes(g.mode) || !g.rules.length || g.rules.length > 50)
            throw Error()
          const rules = g.rules.map(({ col, test, value, fold, direction, unit }) => {
            if (
              ++count > 100 ||
              !head.includes(col) ||
              !tests.includes(test) ||
              typeof value !== 'string' ||
              typeof fold !== 'boolean' ||
              (test.endsWith('relative') &&
                (!units.includes(unit) || !['Next', 'Last'].includes(direction)))
            )
              throw Error()
            return {
              col,
              test,
              value,
              fold,
              ...(test.endsWith('relative') ? { direction, unit } : {}),
            }
          })
          return { mode: g.mode, rules }
        })
        open('')
        write(name)
        set({ mode: f.mode, groups })
        fail('')
      } catch {
        fail('Check filter')
      }
    }
    input.click()
  }
  return (
    <>
      <div className="stLine">
        {saved.length > 0 && (
          <Select
            label="Saved filters"
            items={saved.map((f) => f.name)}
            raw
            placeholder="New filter"
            value={active}
            set={(v) => load(saved.find((f) => f.name === v))}
          />
        )}
        {selected && (
          <button className="stBtn" onClick={() => load(null)}>
            {tr('New filter')}
          </button>
        )}
        {filter.groups.length > 1 && (
          <Select
            label="Combine groups"
            labels={modes}
            value={filter.mode}
            set={(mode) => set({ ...filter, mode })}
          />
        )}
      </div>
      {filter.groups.map((g, i) => (
        <div className="stRuleBlock" key={i}>
          {(filter.groups.length > 1 || g.rules.length > 1) && (
            <div className="stLine">
              <Select
                label={tr('Group') + ' ' + (i + 1)}
                labels={modes}
                value={g.mode}
                set={(mode) => patch(i, { ...g, mode })}
              />
              {filter.groups.length > 1 && (
                <button
                  className="stBtn"
                  onClick={() => set({ ...filter, groups: drop(filter.groups, i) })}
                >
                  {tr('Remove group')}
                </button>
              )}
            </div>
          )}
          {g.rules.map((r, j) => (
            <Rule
              key={j}
              head={head}
              r={r}
              set={(next) => patch(i, { ...g, rules: change(g.rules, j, next) })}
              remove={g.rules.length > 1 ? () => patch(i, { ...g, rules: drop(g.rules, j) }) : null}
            />
          ))}
          <div>
            <button
              className="stLink"
              disabled={g.rules.length >= 50}
              onClick={() => patch(i, { ...g, rules: [...g.rules, condition(g.rules.at(-1).col)] })}
            >
              <Plus size={15} />
              {tr('Add condition')}
            </button>
          </div>
        </div>
      ))}
      <div className="stRow">
        <button
          className="stBtn"
          disabled={filter.groups.length >= 50}
          onClick={() => set({ ...filter, groups: [...filter.groups, group(action.col)] })}
        >
          <Plus size={15} />
          {tr('Add group')}
        </button>
        <button className="btn" onClick={() => show(filter)}>
          {tr('Show matches')}
        </button>
        <button
          className="stBtn"
          onClick={() =>
            apply({
              op: 'Filter',
              col: filter.groups[0].rules[0].col,
              scope: current ? scope : { filter, query, order: scope.order, asOf: Date.now() },
            })
          }
        >
          {tr('Apply')}
        </button>
      </div>
      <small>
        {tr(
          'Show matches keeps all rows. Apply keeps only matches in the table. Undo restores the other rows.',
        )}
      </small>
      <details className="stMatch">
        <summary>{tr('Saved filters')}</summary>
        <div className="stLine">
          <Field label="Filter name" maxLength={80} value={name} set={write} />
          <button className="stBtn" disabled={!canSave} onClick={remember}>
            {tr(selected ? 'Update filter' : 'Save filter')}
          </button>
          {selected && (
            <button
              className="stBtn"
              onClick={() => {
                store(saved.filter((x) => x !== selected))
                open('')
              }}
            >
              {tr('Delete filter')}
            </button>
          )}
          <button
            className="stBtn"
            disabled={!validName}
            onClick={() =>
              save(
                'yepmix-filter.json',
                JSON.stringify({ name: validName, filter }),
                'application/json',
                { sample: true },
              )
            }
          >
            <Download size={14} />
            {tr('Download filter')}
          </button>
          <button className="stBtn" onClick={importFilter}>
            {tr('Load filter')}
          </button>
        </div>
        <small>
          {tr(
            'Named filters stay in this tab. Download a filter to reuse it later. Search terms are excluded.',
          )}
        </small>
        {error && <p ref={toolAlert} role="alert">{tr(error)}</p>}
      </details>
    </>
  )
}
