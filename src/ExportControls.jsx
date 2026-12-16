import { tr } from './i18n'
import { Dropdown } from './Dropdown'
import { Field, Patch, Toggle } from './StudioFields.jsx'
import { contactFields } from './contactCards.js'
import { ChevronDown, Plus, X } from 'lucide-react'

export function ContactForm({ head, map, change }) {
  const field = (label, value, set) => (
    <div className="stField">
      <span>{tr(label)}</span>
      <Dropdown
        label={tr(label)}
        value={value}
        onChange={set}
        options={[{ value: '', label: tr('Skip') }, ...head.map((h) => ({ value: h, label: h }))]}
      />
    </div>
  )
  const update = (i, patch) =>
    change({
      ...map,
      custom: map.custom.map((entry, j) => (j === i ? { ...entry, ...patch } : entry)),
    })
  return (
    <>
      <small>
        {tr(
          'Each contact needs a full name or a first or last name. Only mapped fields are included.',
        )}
      </small>
      <div className="stContactFields">
        {Object.entries(contactFields).map(([key, label]) => (
          <div key={key}>{field(label, map[key], (value) => change({ ...map, [key]: value }))}</div>
        ))}
      </div>
      {map.custom.map(({ key, column }, i) => (
        <div className="stLine" key={i}>
          {field('Source column', column, (value) => update(i, { column: value }))}
          <Field
            label="Custom field (X-)"
            value={key}
            maxLength={48}
            placeholder="CUSTOMER-ID"
            set={(value) => update(i, { key: value })}
          />
          <button
            className="stBtn"
            aria-label={tr('Remove field') + ' ' + (i + 1)}
            onClick={() => change({ ...map, custom: map.custom.filter((_, j) => i !== j) })}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      <div className="stRow">
        <button
          className="stBtn"
          disabled={map.custom.length >= head.length}
          onClick={() => change({ ...map, custom: [...map.custom, { column: '', key: '' }] })}
        >
          <Plus size={15} />
          {tr('Add custom field')}
        </button>
      </div>
    </>
  )
}

export function RowOptions({ data, opts, set, selected }) {
  const fields = { state: opts, set }
  const showMatches = data.scope.filter || data.query || opts.range === 'matches'
  const showSelected = selected.length || opts.range === 'selected'
  const csv = opts.format === 'csv'
  return (
    <>
      {showMatches || showSelected || data.scope.order ? (
        <div className="stLine">
          {showMatches || showSelected ? (
            <Patch
              {...fields}
              prop="range"
              label="Rows to export"
              labels={{
                all: 'All rows',
                ...(showMatches ? { matches: 'Matching rows' } : {}),
                ...(showSelected ? { selected: 'Selected rows' } : {}),
              }}
            />
          ) : null}
          {data.scope.order && (
            <Toggle
              label="Keep current sort order"
              on={opts.sorted}
              set={(sorted) => set({ ...opts, sorted })}
            />
          )}
        </div>
      ) : null}
      {csv && opts.range === 'all' && (
        <details className="stSlices">
          <summary>
            {tr('Export a range of rows')}
            {opts.offset || opts.maxCount
              ? ' · ' +
                tr('Rows to skip') +
                ' ' +
                (opts.offset || 0) +
                ' · ' +
                tr('Maximum rows') +
                ' ' +
                (opts.maxCount || '∞')
              : ''}
            <ChevronDown size={16} />
          </summary>
          <div className="stLine">
            <Patch
              {...fields}
              label="Rows to skip"
              prop="offset"
              type="number"
              min="0"
              placeholder="0"
            />
            <Patch
              {...fields}
              label="Maximum rows"
              prop="maxCount"
              type="number"
              min="1"
              placeholder={tr('All remaining rows')}
            />
            <button className="stBtn" onClick={() => set({ ...opts, offset: '', maxCount: '' })}>
              {tr('Reset')}
            </button>
          </div>
        </details>
      )}
      {data.dates && opts.format !== 'vcf' && (
        <Toggle
          label="Include record dates (UTC)"
          on={opts.includeDates}
          set={(includeDates) => set({ ...opts, includeDates })}
        />
      )}
      {csv && data.types?.some((t) => t === 'Date and time' || t === 'Checkbox') && (
        <Toggle
          label="Use TRUE/FALSE and UTC timestamps"
          on={opts.standard}
          set={(standard) => set({ ...opts, standard })}
        />
      )}
    </>
  )
}
