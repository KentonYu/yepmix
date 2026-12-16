import { useState } from 'react'
import { Check, Download, Search } from 'lucide-react'
import { Select, Patch, Toggle } from './StudioFields'
import { types, conditions, actions, interval } from './validation.js'
import { tr, locale } from './i18n'
import { save } from './data.js'

export const defaultRule = {
  kind: 'Whole number',
  comparison: 'Any valid value',
  failure: 'Report only',
  allowBlank: false,
  replacement: '',
}
const formats = {
  'Whole number': '42',
  'Decimal number': '12.50',
  'Date only': '2026-12-31',
  'Time only': '14:30:00',
  'Date and time': '2026-12-31 14:30:00',
  'Text length': '8',
}
const count = (n) => n.toLocaleString(locale)

function Summary({ report }) {
  return (
    <div className="stValidationSummary" role="status">
      <div className="stRow">
        <span>
          {tr('Checked')} <b>{count(report.checked)}</b>
        </span>
        <span className={report.failed ? 'stFailed' : 'stPassed'}>
          {tr('Failed')} <b>{count(report.failed)}</b>
        </span>
        {report.skipped > 0 && (
          <span>
            {tr('Skipped')} <b>{count(report.skipped)}</b>
          </span>
        )}
      </div>
      {report.sample.length > 0 && (
        <div className="stRow stPreview">
          {report.sample.map(({ row, value }) => (
            <span key={row}>
              #{count(row)} · <bdi>{value.trim() ? value : tr('Empty value')}</bdi>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function Validation({ action, set, apply, call }) {
  const [preview, show] = useState()
  const { kind, comparison, allowBlank, failure } = action
  const checked = preview?.rule === action
  const list = kind === 'List of values'
  const any = comparison === 'Any valid value'
  const field = { state: action, set }
  return (
    <>
      <div className="stLine">
        <Select
          label="Data type"
          items={types}
          value={kind}
          set={(kind) =>
            set({
              ...action,
              kind,
              value: '',
              other: '',
              comparison: kind === 'Text length' ? 'At least' : 'Any valid value',
            })
          }
        />
        {!list && (
          <>
            <Select
              label="Condition"
              items={
                kind === 'Text length'
                  ? conditions.filter((c) => c !== 'Any valid value')
                  : conditions
              }
              value={comparison}
              set={(comparison) => set({ ...action, comparison, other: '' })}
            />
            {!any && (
              <Patch
                {...field}
                prop="value"
                label={interval(comparison) ? 'Lower bound' : 'Value'}
                placeholder={formats[kind]}
                maxLength={120}
              />
            )}
            {interval(comparison) && (
              <Patch
                {...field}
                prop="other"
                label="Upper bound"
                placeholder={formats[kind]}
                maxLength={120}
              />
            )}
          </>
        )}
      </div>
      {list ? (
        <label className="stField">
          <span>{tr('Enter one allowed value per line.')}</span>
          <textarea
            value={action.value}
            rows={4}
            maxLength={500000}
            onChange={(e) => set({ ...action, value: e.target.value })}
            placeholder={'London\nParis\nBoston'}
          />
          <small>{tr('Match case and spaces exactly.')}</small>
        </label>
      ) : (
        <small>
          {tr('Example')} · {formats[kind]}
          {interval(comparison)
            ? ' · ' +
              tr(
                comparison === 'Between'
                  ? 'Both bounds are included.'
                  : 'Both bounds are excluded.',
              )
            : ''}
        </small>
      )}
      <div className="stLine">
        <Patch {...field} prop="failure" label="On failure" items={actions} />
        {failure === 'Replace value' && (
          <Patch {...field} prop="replacement" label="Replace with" maxLength={1024} />
        )}
        <Toggle
          label="Skip blanks"
          on={allowBlank}
          set={(allowBlank) => set({ ...action, allowBlank })}
        />
      </div>
      {checked && <Summary report={preview.report} />}
      <div className="stRow">
        <button
          className="stBtn"
          onClick={() =>
            call({ type: 'check', step: action }, (report) => show({ report, rule: action }))
          }
        >
          <Search size={15} />
          {tr('Preview changes')}
        </button>
        <button
          className="btn"
          disabled={!checked && failure !== 'Report only'}
          onClick={() => apply(action)}
        >
          <Check size={16} />
          {tr('Apply')}
        </button>
        {!checked && failure !== 'Report only' && (
          <small>{tr('Preview the affected rows first.')}</small>
        )}
      </div>
    </>
  )
}

export function Reports({ reports, call }) {
  if (!reports?.length) return null
  const download = (index) =>
    call({ type: 'report', index }, (file) =>
      save(
        index == null ? 'validationfailures.csv' : 'validationfailures-' + (index + 1) + '.csv',
        file,
        'text/csv;charset=utf-8',
      ),
    )
  const total = reports.reduce((n, r) => n + r.failed, 0)
  return (
    <section className="stBox stReports">
      <div className="stRow stTitle">
        <strong>
          {tr('Validation report')} · {count(total)}
        </strong>
        <button className="stBtn" onClick={() => download()}>
          <Download size={15} />
          {tr('Download report')}
        </button>
      </div>
      <small>{tr('Row numbers and original values refer to the data when each rule ran.')}</small>
      {reports.map((report, i) => (
        <details key={i + '-' + report.col} open={i === reports.length - 1}>
          <summary>
            #{i + 1} · <bdi>{report.col}</bdi> · {tr(report.kind)}
            {report.comparison ? ' · ' + tr(report.comparison) : ''} · {tr(report.failure)} ·{' '}
            {count(report.failed)}/{count(report.checked)}
          </summary>
          <Summary report={report} />
          {reports.length > 1 && (
            <button className="stBtn" onClick={() => download(i)}>
              <Download size={15} />
              {tr('Download report')} #{i + 1}
            </button>
          )}
        </details>
      ))}
    </section>
  )
}
