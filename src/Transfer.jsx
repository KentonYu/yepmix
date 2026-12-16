import { useState } from 'react'
import { FolderInput, Download } from 'lucide-react'
import { Sheet } from './Records.jsx'
import { Dropdown } from './Dropdown'
import { Toggle } from './StudioFields'
import { tr, locale } from './i18n'
import { save } from './data.js'
import { suggestion } from './crossSettings.js'

const fmt = (n) => n.toLocaleString(locale)
const path = (e) => [e.folder, e.name].filter(Boolean).join(' / ')
function defaultFields(head, names) {
  const used = new Set(head.filter((h) => names.includes(h)))
  return head.map((h) => {
    if (names.includes(h)) return h
    const guess = suggestion(h, names)
    if (used.has(guess)) return ''
    used.add(guess)
    return guess
  })
}
export default function Transfer({ active, dirty, selected, data, call, finish, saved }) {
  const [list, show] = useState()
  const [target, choose] = useState()
  const [head, load] = useState([])
  const [fields, map] = useState([])
  const [move, setMove] = useState(false)
  const [skip, allow] = useState(false)
  const [summary, preview] = useState()
  const [error, fail] = useState('')
  function clear() {
    fail('')
    preview(null)
    allow(false)
  }
  function start() {
    clear()
    choose(null)
    setMove(false)
    call({ type: 'directory' }, (items) =>
      show(
        items
          .filter((e) => e.id !== active?.id)
          .sort((a, b) => path(a).localeCompare(path(b), locale)),
      ),
    )
  }
  function change(id) {
    clear()
    const entry = list.find((e) => e.id === id)
    call(
      { type: 'targetHead', entry },
      (names) => {
        choose(entry)
        load(names)
        map(defaultFields(data.head, names))
      },
      fail,
    )
  }
  const opts = { fields, ids: selected, move, skip }
  const request = { target, active, opts }
  const invalid = move ? !fields.every(Boolean) : !fields.some(Boolean)
  return (
    <>
      <button className="stBtn" onClick={start}>
        <FolderInput size={14} />
        {tr('Copy or move')}
      </button>
      {list && (
        <Sheet
          title={tr('Copy or move') + ' · ' + fmt(selected.length)}
          close={() => show(null)}
          error={error}
          wide
        >
          <div className="stSheetBody">
            {!list.length ? (
              <p>
                {tr(
                  'Save another collection first. To reuse these columns, clone this collection without rows.',
                )}
              </p>
            ) : (
              <>
                <div className="stField">
                  <span>{tr('Destination collection')}</span>
                  <Dropdown
                    label={tr('Destination collection')}
                    value={target?.id || ''}
                    options={[
                      { value: '', label: tr('Destination collection'), disabled: true },
                      ...list.map((e) => ({ value: e.id, label: path(e) })),
                    ]}
                    onChange={change}
                  />
                </div>
                {active?.id && !dirty ? (
                  <Toggle
                    label="Move instead of copying"
                    on={move}
                    set={(v) => {
                      clear()
                      setMove(v)
                    }}
                  />
                ) : (
                  <small>
                    {tr(
                      'Save changes to the source collection before moving rows. You can copy now.',
                    )}
                  </small>
                )}
                {target && (
                  <>
                    <small>
                      {tr(
                        move
                          ? 'Map every column to move rows.'
                          : 'Choose the columns to copy. The source stays unchanged.',
                      )}
                    </small>
                    {fields.map((to, i) => (
                      <div className="stLine stTransferField" key={i}>
                        <strong>
                          {data.head[i]}{' '}
                          {data.properties?.[i]?.hidden && <small>({tr('Hidden')})</small>}
                        </strong>
                        <div className="stField">
                          <Dropdown
                            label={tr('Map to') + ' · ' + data.head[i]}
                            value={to}
                            options={[
                              { value: '', label: tr(move ? 'Map to' : 'Skip column') },
                              ...head.map((h) => ({
                                label: h,
                                value: h,
                                disabled: fields.includes(h) && h !== to,
                              })),
                            ]}
                            onChange={(v) => {
                              clear()
                              map(fields.map((h, j) => (i === j ? v : h)))
                            }}
                          />
                        </div>
                      </div>
                    ))}
                    {summary && (
                      <>
                        <strong>
                          {tr('Ready')} · {fmt(summary.ready)}　{tr('Conflicts')} ·{' '}
                          {fmt(summary.blocked)}
                        </strong>
                        {summary.blocked > 0 && (
                          <>
                            <div className="stImportIssues">
                              {summary.issues.map((item) => (
                                <div key={item.row}>
                                  <small>
                                    {tr('Row')} {item.row} · {item.name}
                                  </small>
                                  <span>{tr(item.reason)}</span>
                                  <strong>{item.value}</strong>
                                </div>
                              ))}
                            </div>
                            <div className="stRow">
                              <button
                                className="stBtn"
                                onClick={() =>
                                  save(
                                    'yepmix-transfer-issues.csv',
                                    summary.report,
                                    'text/csv;charset=utf-8',
                                  )
                                }
                              >
                                <Download size={14} />
                                {tr('Download issues')}
                              </button>
                              {!!summary.ready && (
                                <Toggle
                                  label="Skip conflicts and keep those rows in the source"
                                  on={skip}
                                  set={allow}
                                />
                              )}
                            </div>
                          </>
                        )}
                        {!!summary.examples.length && (
                          <div className="tableWrap stBulkPreview">
                            <table>
                              <thead>
                                <tr>
                                  {head.map((h) => (
                                    <th key={h}>{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {summary.examples.map((row, i) => (
                                  <tr key={i}>
                                    {row.map((s, j) => (
                                      <td key={j}>{s || '—'}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        <small>
                          {tr(
                            move
                              ? 'Moving updates both saved collections and clears the current undo history.'
                              : 'Copying adds these rows to the saved destination.',
                          )}
                        </small>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </div>
          {target && (
            <div className="stRow stSheetFooter">
              {!summary ? (
                <button
                  className="btn"
                  disabled={invalid}
                  onClick={() => call({ type: 'previewTransfer', ...request }, preview, fail)}
                >
                  {tr('Preview transfer')}
                </button>
              ) : (
                <button
                  className="btn"
                  disabled={!summary.ready || (!!summary.blocked && !skip)}
                  onClick={() =>
                    call(
                      { type: 'transfer', ...request, saved },
                      (out) => {
                        show(null)
                        finish(out)
                      },
                      fail,
                    )
                  }
                >
                  {tr(move ? 'Move rows' : 'Copy rows')} · {fmt(summary.ready)}
                </button>
              )}
            </div>
          )}
        </Sheet>
      )}
    </>
  )
}
