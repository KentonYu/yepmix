import { useState } from 'react'
import { ArrowRight, Download } from 'lucide-react'
import { Dropdown } from './Dropdown'
import { Field, Select, Toggle } from './StudioFields'
import { tr, locale } from './i18n'
import { save, uniqueName } from './data.js'
import { columnTypes } from './columnTypes.js'
import { activeFields, draftMapping, mappingIssue } from './importSettings.js'

function Sample({ head, rows }) {
  return (
    <div className="tableWrap stBulkPreview">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((s, j) => (
                <td key={j}>{s || '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
const fmt = (n) => n.toLocaleString(locale)
export function ImportSummary({ summary }) {
  if (!summary) return null
  return (
    <div className="stRow stImportCounts" role="status">
      <span>
        {tr('Rows')} · {fmt(summary.total)}
      </span>
      <strong>
        {tr('Accepted rows')} · {fmt(summary.accepted)}
      </strong>
      {!!summary.affected && (
        <span>
          {tr('Rows with issues')} · {fmt(summary.affected)}
        </span>
      )}
      {!!(summary.total - summary.accepted) && (
        <span>
          {tr('Skipped rows')} · {fmt(summary.total - summary.accepted)}
        </span>
      )}
    </div>
  )
}
export default function ImportColumns({ tables, view, configure, call, clear }) {
  const [index, select] = useState(0)
  const [preview, show] = useState()
  const [initial] = useState(() => view.mapping || draftMapping(tables))
  const mapping = view.mapping || initial
  const { maps, fields } = mapping
  const current = tables[index]
  const names = tables.map((t, i) => i + 1 + '. ' + t.name)
  const active = activeFields(mapping)
  const shared = new Set(maps.filter((_, i) => i !== index).flat())
  function change(patch) {
    show(null)
    clear()
    const next = { ...mapping, ...patch }
    if (!activeFields(next).includes(next.created)) delete next.created
    configure({ ...view, mapping: next })
  }
  function assign(j, value) {
    const next = fields.slice()
    const id =
      value === 'new'
        ? next.push({
            name: uniqueName(
              active.map((k) => fields[k].name),
              current.head[j],
            ),
            type: current.guesses[j],
          }) - 1
        : Number(value)
    change({
      fields: next,
      maps: maps.map((map, i) => (i !== index ? map : map.map((v, k) => (j === k ? id : v)))),
    })
  }
  function edit(id, patch) {
    change({ fields: fields.map((f, k) => (k === id ? { ...f, ...patch } : f)) })
  }
  const issue = mappingIssue(mapping)
  return (
    <div className="stImportMap">
      <div className="stLine">
        {tables.length > 1 && (
          <Select
            label="File"
            items={names}
            raw
            value={names[index]}
            set={(v) => select(names.indexOf(v))}
          />
        )}
        {tables.length > 1 && (
          <small>
            {fmt(current.count)} {tr('Rows')}
          </small>
        )}
        <small>
          {tr('Types are suggested from the first 100 rows. Keep IDs and postal codes as text.')}
        </small>
      </div>
      {current.head.map((name, j) => {
        const id = maps[index][j],
          field = fields[id]
        const options = [
          { value: '-1', label: tr('Skip column') },
          ...(id === -1 || shared.has(id) ? [{ value: 'new', label: tr('New column') }] : []),
          ...active
            .filter((k) => k === id || !maps[index].includes(k))
            .map((k) => ({ value: String(k), label: fields[k].name || tr('Column name') })),
        ]
        return (
          <div className="stMapItem" key={index + '-' + j}>
            <div>
              <strong>{name}</strong>
              <small>{current.samples[j] || '—'}</small>
            </div>
            {tables.length > 1 ? (
              <div className="stField">
                <span>{tr('Map to')}</span>
                <Dropdown
                  label={tr('Map to') + ' · ' + name}
                  value={String(id)}
                  options={options}
                  onChange={(v) => assign(j, v)}
                />
              </div>
            ) : (
              <Toggle
                label="Skip column"
                on={id === -1}
                set={(on) => assign(j, on ? '-1' : String(j))}
              />
            )}
            {field && (
              <>
                <Field
                  label={shared.has(id) ? 'Shared column name' : 'Column name'}
                  value={field.name}
                  set={(name) => edit(id, { name })}
                />
                <Select
                  label="Data type"
                  items={columnTypes}
                  value={field.type}
                  set={(type) => edit(id, { type })}
                />
              </>
            )}
          </div>
        )
      })}
      <div className="stLine stDateMap">
        <div className="stField">
          <span>{tr('Created at')}</span>
          <Dropdown
            label={tr('Created at')}
            value={String(mapping.created ?? '')}
            options={[
              { value: '', label: tr('Import time') },
              ...active.map((id) => ({ value: String(id), label: fields[id].name })),
            ]}
            onChange={(v) => change({ created: v === '' ? undefined : Number(v) })}
          />
        </div>
        {mapping.created != null && (
          <small>
            {tr(
              'Use ISO dates. Blank or invalid dates use the import time. Invalid dates appear in the report.',
            )}
          </small>
        )}
      </div>
      {tables.length > 1 && (
        <Toggle label="Source file" on={mapping.source} set={(source) => change({ source })} />
      )}
      <Toggle
        label="Skip rows with invalid values"
        on={mapping.reject}
        set={(reject) => change({ reject })}
      />
      {!mapping.reject && <small>{tr('Values that do not match their type stay as text.')}</small>}
      {issue && <small role="status">{tr(issue)}</small>}
      {!preview ? (
        <button
          className="btn"
          disabled={!!issue}
          onClick={() => call({ type: 'previewImport', sheets: view.sheets, mapping }, show)}
        >
          {tr('Preview import')}
        </button>
      ) : (
        <>
          <ImportSummary summary={preview} />
          {!!preview.issues && (
            <>
              <div className="stRow">
                <strong>
                  {tr('Invalid values')} · {fmt(preview.examples.length)} / {fmt(preview.issues)}
                </strong>
                <button
                  className="stBtn"
                  onClick={() =>
                    call({ type: 'importIssues', sheets: view.sheets, mapping }, (report) =>
                      save('yepmix-import-issues.csv', report, 'text/csv;charset=utf-8'),
                    )
                  }
                >
                  <Download size={14} />
                  {tr('Download issues')}
                </button>
              </div>
              <div className="stImportIssues">
                {preview.examples.map(([file, sheet, row, from, to, type, value], i) => (
                  <div key={i}>
                    <small>
                      {file} · {sheet} · {tr('Row')} {row}
                    </small>
                    <span>
                      {from}
                      {from !== to && ' → ' + to} · {tr(type)}
                    </span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
          {!!preview.accepted && (
            <>
              <strong>
                {tr('Accepted rows')} · {fmt(preview.rows.length)} / {fmt(preview.accepted)}
              </strong>
              <Sample head={preview.head} rows={preview.rows} />
              <button
                className="btn"
                onClick={() => {
                  const next = { ...view, mapping }
                  configure(next)
                  call({ type: 'start', view: next, col: preview.head[0] })
                }}
              >
                {tr('Import')} · {fmt(preview.accepted)}
                <ArrowRight size={15} />
              </button>
            </>
          )}
        </>
      )}
    </div>
  )
}
