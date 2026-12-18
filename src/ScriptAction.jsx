import { toolAlert } from './usage'
import { useRef, useState } from 'react'
import { tr } from './i18n'
import { Field } from './StudioFields'

const libraryKey = 'yepmix.scripts.v1'
function library() {
  try {
    const list = JSON.parse(localStorage.getItem(libraryKey) || '[]')
    return list.filter((x) => typeof x?.name === 'string' && typeof x.code === 'string')
  } catch {
    return []
  }
}
function sample({ head, types }) {
  const j = head.findIndex((_, i) => !types?.[i] || ['Text', 'Long text'].includes(types[i]))
  const key = JSON.stringify(head[j < 0 ? 0 : j])
  return (
    'function runOnItem(item) {\n  const value = item[' +
    key +
    ']\n  return { [' +
    key +
    ']: ' +
    (j < 0 ? 'value' : 'value.trim()') +
    ' }\n}'
  )
}

export default function ScriptAction({ data, selected, call, revision, update }) {
  const [code, setCode] = useState(() => sample(data))
  const [out, result] = useState(null)
  const [error, fail] = useState('')
  const [items, list] = useState(library)
  const [title, name] = useState('')
  const area = useRef(null)
  const count = selected.length || data.total
  const scope = JSON.stringify([revision, data.scope, selected])
  const tested = out?.scope === scope && out.preview
  const label = title.trim()
  function edit(value) {
    setCode(value)
    result(null)
    fail('')
  }
  function execute(preview) {
    fail('')
    result(null)
    call(
      { type: 'script', preview, ids: selected, code },
      ({ next, ...summary }) => {
        if (next) update(next, { type: 'step' })
        result({ ...summary, scope, preview })
      },
      fail,
    )
  }
  function store(key, remove = false) {
    const current = library()
    if (
      current.some((item) => item.name === key) &&
      !window.confirm(tr(remove ? 'Delete script?' : 'Replace saved script?') + ' ' + key)
    )
      return
    const next = current.filter((x) => x.name !== key)
    if (!remove) next.unshift({ name: key, code })
    try {
      localStorage.setItem(libraryKey, JSON.stringify(next))
      list(next)
      if (remove && label === key) name('')
      fail('')
    } catch {
      fail(tr('Could not save scripts in this browser.'))
    }
  }
  function insert(key) {
    const node = area.current
    const start = node.selectionStart
    const part = 'item[' + JSON.stringify(key) + ']'
    if (code.length + part.length - (node.selectionEnd - start) > 64000) return
    edit(code.slice(0, start) + part + code.slice(node.selectionEnd))
    node.focus()
    requestAnimationFrame(() => node.setSelectionRange(start + part.length, start + part.length))
  }
  return (
    <div className="stScript">
      <div className="stRow">
        <strong>
          {tr(
            selected.length
              ? 'Selected rows'
              : data.total < data.count
                ? 'Matching rows'
                : 'All rows',
          )}{' '}
          · {count}
        </strong>
        <small>{tr('Local only. Scripts cannot access the network or browser storage.')}</small>
      </div>
      <p>
        {tr(
          'Return an object with existing column names to edit a row, or null to skip it. Use scriptCache across rows and console.log to inspect values.',
        )}
      </p>
      <textarea
        aria-label="JavaScript"
        spellCheck={false}
        ref={area}
        maxLength={64000}
        rows={6}
        value={code}
        onChange={(e) => edit(e.target.value)}
      />
      <div className="stRow stScriptFields">
        <small>{tr('Insert field')}</small>
        {data.head.map((key, j) => (
          <button
            className="stLink"
            key={key}
            title={tr(data.types?.[j] || 'Text')}
            onClick={() => insert(key)}
          >
            {key}
          </button>
        ))}
      </div>
      <div className="stRow">
        <button
          className={tested ? 'stBtn' : 'btn'}
          disabled={!code.trim() || !count}
          onClick={() => execute(true)}
        >
          {tr('Preview changes')} · {Math.min(5, count)}
        </button>
        <button
          className={tested ? 'btn' : 'stBtn'}
          disabled={!tested}
          onClick={() => execute(false)}
        >
          {tr('Run script')} · {count}
        </button>
      </div>
      {error && (
        <div className="stError" ref={toolAlert} role="alert">
          {error}
        </div>
      )}
      {out && (tested || !out.preview) && (
        <div className="stScriptResult">
          <strong role="status">
            {tr(tested ? 'Preview only' : 'Script complete')} · {tr('Processed')} {out.processed} ·{' '}
            {tr('Edited')} {out.edited}
          </strong>
          {tested &&
            out.examples.map(([id, changes]) => (
              <div key={id}>
                <small>
                  {tr('Record')} {id + 1}
                </small>
                {changes.length
                  ? changes.map(([key, before, after]) => (
                      <div key={key}>
                        <b>{key}</b> <del>{before || '∅'}</del> → <ins>{after || '∅'}</ins>
                      </div>
                    ))
                  : tr('Unchanged')}
              </div>
            ))}
          {!!out.logs.length && <pre>{out.logs.join('\n')}</pre>}
        </div>
      )}
      <details>
        <summary>
          {tr('Saved scripts')} · {items.length}
        </summary>
        <small>
          {tr('Saved in this browser')} · {tr('Preview before saving.')}
        </small>
        <div className="stLine">
          <Field label="Script name" value={title} set={name} maxLength={80} />
          <button className="stBtn" disabled={!label || !out} onClick={() => store(label)}>
            {tr('Save script')}
          </button>
        </div>
        {items.map((item) => (
          <div className="stRow" key={item.name}>
            <button
              className="stLink"
              onClick={() => {
                edit(item.code)
                name(item.name)
              }}
            >
              {item.name}
            </button>
            <button className="stBtn" onClick={() => store(item.name, true)}>
              {tr('Delete')}
            </button>
          </div>
        ))}
      </details>
    </div>
  )
}
