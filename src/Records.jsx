import { toolAlert } from './usage'
import { useState, useRef, useEffect } from 'react'
import { X, Copy, Download } from 'lucide-react'
import { tr, locale } from './i18n'
import { save } from './data.js'
import { Field, Toggle, Select } from './StudioFields'
import { visible, asBoolean, validType } from './columnTypes.js'
import { Dropdown } from './Dropdown'

const fmt = (n) => n.toLocaleString(locale)
export function Sheet({ title, wide = false, dirty, close, error, children }) {
  const dialog = useRef()
  const [discard, ask] = useState(false)
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    element.querySelector('[data-start]')?.focus()
    return () => element.close()
  }, [])
  function cancel() {
    if (discard) ask(false)
    else if (dirty) ask(true)
    else close()
  }
  return (
    <dialog
      className={'stSheet' + (wide ? ' stWide' : '')}
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="stRow stTitle">
        <strong>{title}</strong>
        <button className="stMini" aria-label={tr('Close')} onClick={cancel}>
          <X size={16} />
        </button>
      </div>
      <div hidden={discard}>{children}</div>
      {discard && (
        <div className="stRow stDiscard">
          <strong>{tr('Discard unsaved changes?')}</strong>
          <button className="stBtn" onClick={() => ask(false)}>
            {tr('Keep editing')}
          </button>
          <button className="btn" onClick={close}>
            {tr('Discard')}
          </button>
        </div>
      )}
      {error && !discard && (
        <div ref={toolAlert} role="alert" className="stError">
          {error}
        </div>
      )}
    </dialog>
  )
}

export function RecordForm({ data, apply, drawer, ...sheet }) {
  const { row } = drawer
  const creating = row == null
  const original = creating ? data.head.map(() => '') : data.rows[data.ids.indexOf(row)]
  const [values, set] = useState(original)
  const dirty = values.some((v, j) => v !== original[j])
  function update(j, v) {
    set(values.map((x, i) => (j === i ? v : x)))
  }
  const unique = data.properties?.findIndex((p) => p?.unique) ?? -1
  const duplicate = unique >= 0 && sheet.error?.includes(tr('Duplicate key'))
  const title = creating ? tr('New record') : tr('Edit record') + ' · ' + (row + 1)
  return (
    <Sheet
      title={title}
      dirty={dirty}
      {...sheet}
      error={
        duplicate
          ? sheet.error + ' · ' + data.head[unique] + ' · ' + values[unique].slice(0, 120)
          : sheet.error
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          apply({ op: creating ? 'New record' : 'Edit record', values, row })
        }}
      >
        <div className="stSheetBody">
          {!creating && data.dates && (
            <div className="stRecordTime">
              {data.dates[data.ids.indexOf(row)].map((ms, i) => (
                <small key={i}>
                  {tr(i ? 'Updated at' : 'Created at')} ·{' '}
                  <time dateTime={new Date(ms).toISOString()}>{new Date(ms).toISOString()}</time>
                </small>
              ))}
            </div>
          )}
          {data.head.map((col, j) => {
            const p = data.properties?.[j],
              type = data.types?.[j],
              value = values[j]
            const props = {
              'aria-label': col,
              'data-start': !j ? '' : undefined,
              value,
              onChange: (e) => update(j, e.target.value),
            }
            const bool = type === 'Checkbox' ? asBoolean(value, !!p?.aliases) : undefined
            const valid = !p?.enforce || !value.trim() || validType(type, value)
            return (
              <div key={col} className="stField">
                <span>
                  {col} {p?.hidden && <small>· {tr('Hidden')}</small>}{' '}
                  {p?.unique && <small>· {tr('Unique values')}</small>}
                </span>
                {type === 'Checkbox' && (!value || bool !== undefined) ? (
                  <Dropdown
                    label={col}
                    value={bool === undefined ? '' : bool ? 'TRUE' : 'FALSE'}
                    options={[
                      { value: '', label: tr('Blank') },
                      { value: 'TRUE', label: 'TRUE' },
                      { value: 'FALSE', label: 'FALSE' },
                    ]}
                    onChange={(v) => update(j, v)}
                  />
                ) : type === 'Long text' || /[\n\r]/.test(original[j]) ? (
                  <textarea {...props} />
                ) : (
                  <input
                    {...props}
                    type={
                      type === 'Date only' && (!original[j] || validType(type, original[j]))
                        ? 'date'
                        : 'text'
                    }
                  />
                )}
                {!valid && (
                  <small className="stError">
                    {tr('Value does not match the column type.')} {tr(type)}
                  </small>
                )}
                {p?.description && <small>{p.description}</small>}
              </div>
            )
          })}
        </div>
        <div className="stRow stSheetFooter">
          <button type="submit" className="btn" disabled={!creating && !dirty}>
            {tr('Save and close')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}

export function MergeRecords({ drawer, data, selected, call, apply, ...sheet }) {
  const [plan, show] = useState(drawer.plan)
  const [values, set] = useState(plan.filled)
  const [remove, drop] = useState(true)
  const dirty = values.some((v, j) => v !== plan.filled[j])
  const pages = Math.ceil(selected.length / 5)
  const items = plan.items.some((c) => c.id === plan.primary)
    ? plan.items
    : [{ id: plan.primary, values: plan.original }, ...plan.items]
  const change = (j, value) => set(values.map((v, i) => (j === i ? value : v)))
  function load(page, primary = plan.primary) {
    call({ type: 'mergeSelection', ids: selected, primary, page }, (next) => {
      if (next.primary !== plan.primary) set(next.filled)
      show(next)
    })
  }
  return (
    <Sheet
      wide
      title={tr('Merge selected') + ' · ' + fmt(selected.length)}
      dirty={dirty}
      {...sheet}
    >
      <div className="stSheetBody">
        <small>
          {tr(
            'Empty fields use the first available value. Click a source cell to replace the result.',
          )}
        </small>
        <div className="stRow">
          <strong>
            {tr('Primary row')} · {plan.primary + 1}
          </strong>
          <button
            className="stBtn"
            aria-label={tr('Previous page')}
            disabled={!plan.page}
            onClick={() => load(plan.page - 1)}
          >
            ←
          </button>
          {pages > 1 ? (
            <input
              className="stMergePage"
              key={plan.page}
              type="number"
              min={1}
              max={pages}
              aria-label={tr('Page')}
              defaultValue={plan.page + 1}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.currentTarget.value && e.currentTarget.validity.valid)
                  load(Number(e.currentTarget.value) - 1)
              }}
            />
          ) : (
            1
          )}{' '}
          / {pages}
          <button
            className="stBtn"
            aria-label={tr('Next page')}
            disabled={(plan.page + 1) * 5 >= selected.length}
            onClick={() => load(plan.page + 1)}
          >
            →
          </button>
          {dirty && (
            <button className="stLink" onClick={() => set(plan.filled)}>
              {tr('Reset choices')}
            </button>
          )}
        </div>
        <div className="tableWrap stSourceGrid">
          <table>
            <thead>
              <tr>
                <th>{tr('Column')}</th>
                <th>{tr('Result')}</th>
                {items.map(({ id }) => (
                  <th key={id}>
                    <button
                      className="stLink"
                      disabled={dirty || plan.primary === id}
                      onClick={() => load(plan.page, id)}
                    >
                      {plan.primary === id ? tr('Primary row') : tr('Set as primary')} · {id + 1}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.head.map((col, j) => (
                <tr key={col}>
                  <td>
                    {col}
                    {plan.conflict[j] && <small> · {tr('Conflict')}</small>}
                  </td>
                  <td>
                    <textarea
                      aria-label={col}
                      value={values[j]}
                      onChange={(e) => change(j, e.target.value)}
                    />
                  </td>
                  {items.map(({ id, values: source }) => (
                    <td key={id}>
                      <button
                        className="stSourceCell"
                        aria-label={col + ' · ' + (id + 1)}
                        aria-pressed={source[j] === values[j]}
                        onClick={() => change(j, source[j])}
                      >
                        {source[j] || '—'}
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="stRow stSheetFooter">
        <Toggle label="Delete secondary rows" on={remove} set={drop} />
        <button
          className="btn"
          onClick={() =>
            apply({ op: 'Merge selected', ids: selected, values, row: plan.primary, remove })
          }
        >
          {tr('Merge selected')} · {fmt(selected.length)} → {fmt(remove ? 1 : selected.length)}
        </button>
      </div>
    </Sheet>
  )
}

export function PasteRecords({ drawer, data, call, apply, ...sheet }) {
  const [text, write] = useState(drawer.text ?? '')
  const [header, toggle] = useState(() => !drawer.text || /[\n\r]/.test(drawer.text.trimEnd()))
  const [preview, show] = useState()
  const [fields, set] = useState([])
  const columns = data.head.filter((_, j) => visible(data, j))
  const enabled = fields.filter((c) => c.mode !== 'skip')
  const invalid =
    !enabled.length ||
    enabled.some((c) => !c.to?.trim() || (c.mode === 'new' && data.head.includes(c.to))) ||
    new Set(enabled.map((c) => c.to)).size !== enabled.length
  const patch = (i, c) => set(fields.map((f, j) => (i === j ? { ...f, ...c } : f)))
  return (
    <Sheet wide title={tr('Paste rows')} dirty={!!text} {...sheet}>
      <div className="stSheetBody">
        <small>
          {tr('Paste tab-separated cells to append rows. Existing rows stay unchanged.')}
        </small>
        <textarea
          data-start=""
          aria-label={tr('Paste rows')}
          value={text}
          onChange={(e) => {
            write(e.target.value)
            show(null)
          }}
        />
        <div className="stRow">
          <Toggle
            label="First row contains headers"
            on={header}
            set={(v) => {
              toggle(v)
              show(null)
            }}
          />
          <button
            className="stBtn"
            disabled={!text.trim()}
            onClick={() =>
              call({ type: 'pastePreview', text, header }, (out) => {
                show(out)
                set(out.fields)
              })
            }
          >
            {tr('Map columns')}
          </button>
        </div>
        {preview && (
          <>
            <div className="tableWrap stBulkPreview">
              <table>
                <thead>
                  <tr>
                    {fields.map((f, i) => (
                      <th key={i}>
                        {i + 1} · {f.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.sample.map((r, i) => (
                    <tr key={i}>
                      {r.map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {fields.map((f, i) => {
              const label = tr('Destination column') + ' · ' + (i + 1) + ' · ' + f.name
              return (
                <div className="stLine" key={i}>
                  <div className="stField">
                    <span>{label}</span>
                    <Dropdown
                      label={label}
                      value={f.mode === 'existing' ? String(columns.indexOf(f.to)) : f.mode}
                      options={[
                        { value: 'skip', label: tr('Skip column') },
                        { value: 'new', label: tr('New column') },
                        ...columns.map((label, j) => ({ label, value: String(j) })),
                      ]}
                      onChange={(mode) =>
                        patch(
                          i,
                          mode === 'skip' || mode === 'new'
                            ? { mode, to: f.name }
                            : { mode: 'existing', to: columns[Number(mode)] },
                        )
                      }
                    />
                  </div>
                  {f.mode === 'new' && (
                    <Field
                      label="Column name"
                      value={f.to}
                      maxLength={200}
                      set={(to) => patch(i, { to })}
                    />
                  )}
                </div>
              )
            })}
            {invalid && (
              <small className="stError">
                {tr('Use distinct destinations and new column names.')}
              </small>
            )}
          </>
        )}
      </div>
      {preview && (
        <div className="stSheetFooter stRow">
          <button
            className="btn"
            disabled={invalid}
            onClick={() => apply({ op: 'Paste rows', fields, text, header })}
          >
            {tr('Append rows')} · {fmt(preview.count)}
          </button>
        </div>
      )}
    </Sheet>
  )
}

export function SelectionTools({ selected, call, data, open, copy, visibleOnly }) {
  const [format, set] = useState('csv')
  return (
    <>
      <button className="stBtn" onClick={copy}>
        <Copy size={14} />
        {tr('Copy visible cells')}
      </button>
      {selected.length > 1 && (
        <button
          className="stBtn"
          onClick={() =>
            call({ type: 'mergeSelection', ids: selected }, (plan) => open({ kind: 'merge', plan }))
          }
        >
          {tr('Merge selected')}
        </button>
      )}
      <Select
        label="Selection format"
        labels={{ csv: 'CSV', xlsx: 'Excel' }}
        value={format}
        set={set}
      />
      <button
        className="stBtn"
        onClick={() =>
          call({ type: 'exportSelected', ids: selected, format, visibleOnly }, (bytes) =>
            save('yepmix-selected.' + format, bytes),
          )
        }
      >
        <Download size={14} />
        {tr('Export selected')} ({fmt(selected.length)})
      </button>
      {data.properties?.some((p) => p?.hidden) && (
        <small>{tr(visibleOnly ? 'Export visible columns only' : 'All columns')}</small>
      )}
    </>
  )
}

export function PasteRange({ box, cols, data, paste, ...sheet }) {
  const [value, set] = useState('')
  return (
    <Sheet title={tr('Paste cells')} dirty={!!value} {...sheet}>
      <div className="stSheetBody">
        <strong>
          {cols[box.left].name} · {data.ids[box.top] + 1} → {cols[box.right].name} ·{' '}
          {data.ids[box.bottom] + 1}
        </strong>
        <small>
          {tr(
            'Paste a matching rectangle or one value to fill the selection. This replaces existing cells.',
          )}
        </small>
        <textarea
          data-start=""
          aria-label={tr('Paste cells')}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="stRow stSheetFooter">
        <button className="btn" disabled={!value} onClick={() => paste(value)}>
          {tr('Replace cells')}
        </button>
      </div>
    </Sheet>
  )
}
