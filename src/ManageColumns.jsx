import { useState, useRef, useImperativeHandle } from 'react'
import {
  KeyRound,
  GripVertical,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Trash2,
  Plus,
  Download,
  Columns3,
  ExternalLink,
  Info,
} from 'lucide-react'
import { Field, Select, Toggle } from './StudioFields'
import { tr, locale } from './i18n'
import { save, uniqueName } from './data.js'
import { columnTypes, linkFor, draftColumns } from './columnTypes.js'
import { dateValue } from './dateValue.js'

export default function ManageColumns({ data, call, apply, addColumn }) {
  const [list, change] = useState(() => draftColumns(data))
  const [index, pick] = useState(0)
  const [suggestions, open] = useState()
  const [preview, show] = useState()
  const dragging = useRef(null)
  const item = list[index]
  const suggestion = suggestions?.[data.head.indexOf(item.source)]
  const removed = data.head.filter((name) => !list.some((c) => c.source === name))
  const invalid =
    list.some(
      (c) =>
        !c.name.trim() ||
        !Number.isInteger(c.width) ||
        (c.width !== 0 && (c.width < 130 || c.width > 720)),
    ) || new Set(list.map((c) => c.name)).size !== list.length
  function replace(next, i = index) {
    change(next)
    pick(i)
    show(null)
  }
  function patch(obj, i = index) {
    replace(
      list.map((c, j) => (j === i ? { ...c, ...obj } : obj.unique ? { ...c, unique: false } : c)),
    )
  }
  function move(from, to) {
    if (from === null || from === to || to < 0 || to >= list.length) return
    const next = list.slice()
    next.splice(to, 0, ...next.splice(from, 1))
    replace(next, to)
  }
  const section = useRef()
  useImperativeHandle(addColumn, () => () => {
    if (suggestions) add(list)
    else
      call({ type: 'suggestions' }, (out) => {
        open(out)
        add(draftColumns(data))
      })
    requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'nearest' }))
  })
  function add(list) {
    if (list.length >= 100) return
    replace(
      [
        ...list,
        {
          source: null,
          name: uniqueName(
            list.map((c) => c.name),
            tr('New column'),
          ),
          type: 'Text',
          description: '',
          width: 0,
          unique: false,
          hidden: false,
          enforce: false,
        },
      ],
      list.length,
    )
  }
  function type(value) {
    patch({ type: value, enforce: !['Text', 'Long text'].includes(value) })
  }
  const toggleVisibility = (c, i) => (
    <button
      className="stMini"
      title={tr(c.hidden ? 'Show column' : 'Hide column')}
      aria-label={tr(c.hidden ? 'Show column' : 'Hide column') + ' · ' + c.name}
      disabled={!c.hidden && list.filter((x) => !x.hidden).length === 1}
      onClick={() => patch({ hidden: !c.hidden }, i)}
    >
      {c.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
    </button>
  )
  return (
    <>
      <div className="stRow">
        <button
          className="stBtn"
          aria-expanded={!!suggestions}
          onClick={() => {
            if (suggestions) open(null)
            else {
              replace(draftColumns(data), 0)
              call({ type: 'suggestions' }, open)
            }
          }}
        >
          <Columns3 size={15} />
          {tr('Manage columns')}
        </button>
        {data.properties?.some((p) => p?.hidden) && (
          <small>
            {tr('Hidden columns')} · {data.properties.filter((p) => p?.hidden).length}
          </small>
        )}
      </div>
      {suggestions && (
        <section ref={section} className="stBox stManager" aria-label={tr('Manage columns')}>
          <div className="stManageLayout">
            <div>
              <div className="stColumnList">
                {list.map((c, i) => (
                  <div
                    key={i}
                    className={'stColumnRow' + (index === i ? ' active' : '')}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      move(dragging.current, i)
                      dragging.current = null
                    }}
                  >
                    <span
                      draggable
                      className="stGrip"
                      onDragStart={(e) => {
                        dragging.current = i
                        e.dataTransfer.setData('text/plain', String(i))
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      onDragEnd={() => {
                        dragging.current = null
                      }}
                      title={tr('Drag to reorder')}
                    >
                      <GripVertical size={15} />
                    </span>
                    <button className="stName" aria-pressed={index === i} onClick={() => pick(i)}>
                      {c.name || '—'}
                    </button>
                    {c.unique && <KeyRound size={14} aria-label={tr('Unique values')} />}
                    {toggleVisibility(c, i)}
                    <button
                      className="stMini"
                      disabled={!i}
                      aria-label={tr('Move up') + ' · ' + c.name}
                      onClick={() => move(i, i - 1)}
                    >
                      <ChevronUp size={15} />
                    </button>
                    <button
                      className="stMini"
                      disabled={i === list.length - 1}
                      aria-label={tr('Move down') + ' · ' + c.name}
                      onClick={() => move(i, i + 1)}
                    >
                      <ChevronDown size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button className="stLink" disabled={list.length >= 100} onClick={() => add(list)}>
                <Plus size={15} />
                {tr('Add column')}
              </button>
            </div>
            <div className="stRuleBlock">
              <div className="stLine">
                <Field
                  label="Column name"
                  value={item.name}
                  set={(name) => patch({ name })}
                  maxLength={200}
                />
                <Select label="Data type" items={columnTypes} value={item.type} set={type} />
              </div>
              {suggestion && (
                <div className="stRow">
                  <small>
                    {tr('Suggested from the first 100 rows')} · {tr(suggestion)}
                  </small>
                  {item.type !== suggestion && (
                    <button className="stLink" onClick={() => type(suggestion)}>
                      {tr('Use suggestion')}
                    </button>
                  )}
                </div>
              )}
              {item.type === 'Checkbox' && (
                <small>TRUE / FALSE · Yes / No · 1 / 0 · Checked / Unchecked</small>
              )}
              {item.type.startsWith('Date') && (
                <small>
                  {item.type === 'Date only' ? '2026-12-31' : '2026-12-31T14:00:00Z'} · UTC
                </small>
              )}
              {!['Text', 'Long text'].includes(item.type) && (
                <Toggle
                  label="Enforce data type"
                  on={item.enforce}
                  set={(enforce) => patch({ enforce })}
                />
              )}
              <Toggle
                label="Require unique values"
                on={item.unique}
                set={(unique) => patch({ unique })}
              />
              <small>{tr('Only one column can be unique. Blank values are ignored.')}</small>
              <label className="stField">
                <span>
                  {tr('Description')} · {item.description.length}/1000
                </span>
                <textarea
                  aria-label={tr('Description')}
                  value={item.description}
                  maxLength={1000}
                  onChange={(e) => patch({ description: e.target.value })}
                  placeholder="[Label](https://example.com)"
                />
              </label>
              <div className="stLine">
                <Field
                  label="Width in pixels"
                  type="number"
                  min="130"
                  max="720"
                  placeholder={tr('Auto')}
                  value={item.width || ''}
                  set={(value) => patch({ width: Number(value) })}
                />
                <button
                  className="stBtn"
                  disabled={list.length <= 1}
                  onClick={() =>
                    replace(
                      list.filter((_, j) => index !== j),
                      Math.max(0, index - 1),
                    )
                  }
                >
                  <Trash2 size={14} />
                  {tr('Remove column')}
                </button>
              </div>
            </div>
          </div>
          {invalid && (
            <small className="stError">
              {tr('Use unique column names and widths from 130 to 720 pixels.')}
            </small>
          )}
          {!!removed.length && (
            <small className="stError">
              {tr('These columns and their values will be deleted.')} {removed.join(', ')}
            </small>
          )}
          <div className="stRow">
            <button
              className="stBtn"
              disabled={invalid || list.every((c) => c.hidden)}
              onClick={() => call({ type: 'checkColumns', columns: list }, show)}
            >
              {tr('Check all rows')}
            </button>
            {preview && (
              <strong role="status">
                {tr('Issues')} · {preview.count.toLocaleString(locale)}
              </strong>
            )}
            {preview?.report && (
              <button
                className="stBtn"
                onClick={() =>
                  save('yepmix-column-issues.csv', preview.report, 'text/csv;charset=utf-8')
                }
              >
                <Download size={14} />
                {tr('Download issues')}
              </button>
            )}
            {preview?.count === 0 && (
              <button
                className="btn"
                onClick={() => apply({ op: 'Manage columns', columns: list })}
              >
                {tr(removed.length ? 'Confirm deletion and save' : 'Save columns')}
              </button>
            )}
            <button className="stLink" onClick={() => open(null)}>
              {tr('Cancel')}
            </button>
          </div>
          {preview?.count > 0 && (
            <div className="tableWrap stBulkPreview">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tr('Column')}</th>
                    <th>{tr('Value')}</th>
                    <th>{tr('Issue')}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.examples.map(({ row, col, value, reason }, i) => (
                    <tr key={i}>
                      <td>{row}</td>
                      <td>{col}</td>
                      <td>{value}</td>
                      <td>{tr(reason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  )
}
export function ColumnNote({ name, note }) {
  const parts = [],
    links = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/gi
  let start = 0
  for (const match of note.matchAll(links)) {
    const url = linkFor('URL', match[2])
    if (!url) continue
    parts.push(
      note.slice(start, match.index),
      <a key={match.index} href={url} target="_blank" rel="noopener noreferrer">
        {match[1]} <ExternalLink size={12} />
      </a>,
    )
    start = match.index + match[0].length
  }
  return (
    <div className="stNote">
      <button className="stMini" aria-label={tr('Description') + ' · ' + name}>
        <Info size={14} />
      </button>
      <div>
        <strong>{name}</strong>
        {parts}
        {note.slice(start)}
      </div>
    </div>
  )
}
export function Resize({ col, apply }) {
  const drag = useRef()
  return (
    <span
      className="stResize"
      title={tr('Resize column')}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        const handle = e.currentTarget
        const th = handle.closest('th')
        drag.current = { x: e.clientX, width: th.getBoundingClientRect().width }
        handle.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const start = drag.current
        if (!start) return
        start.next = Math.max(130, Math.min(720, Math.round(start.width + e.clientX - start.x)))
        e.currentTarget.style.transform = 'translateX(' + (start.next - start.width) + 'px)'
      }}
      onLostPointerCapture={(e) => {
        drag.current = null
        e.currentTarget.style.transform = ''
      }}
      onPointerUp={(e) => {
        if (drag.current?.next) apply({ op: 'Resize column', col, width: drag.current.next })
      }}
    />
  )
}

export function CellEditor({ edit, type, cancel, editing, apply, commit }) {
  const date = type === 'Date only',
    time = type === 'Date and time'
  const stamp = time && dateValue(edit.value)
  const iso =
    time && Number.isFinite(stamp) ? new Date(stamp).toISOString().slice(0, -1) : edit.value
  const props = {
    autoFocus: true,
    'aria-label': tr('Edit cell'),
    onKeyDown: (e) => {
      if (e.nativeEvent.isComposing) return
      if (e.key === 'Escape') cancel()
      if (
        e.key === 'Tab' ||
        (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (type !== 'Long text' && !e.shiftKey)))
      ) {
        e.preventDefault()
        commit(edit, e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0)
      }
    },
  }
  return (
    <div className="stRow stCell">
      <label>
        {edit.col} · {edit.row + 1} {time ? 'UTC' : ''}
      </label>
      {(date || time) &&
      (!edit.value || (time ? Number.isFinite(stamp) : dateValue(edit.value) !== undefined)) ? (
        <input
          {...props}
          className="stCalendar"
          type={date ? 'date' : 'datetime-local'}
          step={time ? '0.001' : undefined}
          value={iso}
          onChange={(e) =>
            editing({ ...edit, value: e.target.value + (time && e.target.value ? 'Z' : '') })
          }
        />
      ) : (
        <textarea
          {...props}
          value={edit.value}
          onChange={(e) => editing({ ...edit, value: e.target.value })}
        />
      )}
      <button className="btn" onClick={() => apply(edit)}>
        {tr('Apply')}
      </button>
      <button className="stBtn" onClick={cancel}>
        {tr('Cancel')}
      </button>
    </div>
  )
}
