import { useState } from 'react'
import { History, Undo2, Redo2 } from 'lucide-react'
import { tr, locale } from './i18n'

export default function Changes({ entries, call }) {
  const [all, expand] = useState(false)
  if (!entries.length) return null
  const stamp = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' })
  function reverse(entry) {
    if (
      Date.now() - entry.at > 300000 &&
      !window.confirm(tr('This change is over five minutes old. Continue?'))
    )
      return
    call({ type: 'reverse', index: entry.index })
  }
  return (
    <details className="stChanges">
      <summary>
        <History size={16} />
        {tr('Changes')} · {entries.length}
      </summary>
      <small>{tr('Undo or redo one change. A new edit clears the redo list.')}</small>
      {(all ? entries : entries.slice(0, 10)).map((e) => {
        const label = tr(e.applied ? 'Undo' : 'Redo')
        return (
          <div className="stChange" key={e.serial}>
            <div>
              <strong>
                {tr(e.op)}
                {e.label && ' · ' + e.label}
                {e.row && ' · ' + tr('Row') + ' ' + e.row}
                {e.count &&
                  (e.width
                    ? ' · ' + e.count + ' × ' + e.width
                    : ' · ' + tr('Rows') + ' ' + e.count)}
              </strong>
              <small>
                <time dateTime={new Date(e.at).toISOString()}>{stamp.format(e.at)}</time>
                {!e.applied && ' · ' + tr('Undone')}
              </small>
              {!e.enabled && <small>{tr('Reverse the dependent changes first.')}</small>}
            </div>
            <button
              className="stBtn"
              disabled={!e.enabled}
              aria-label={label + ' · ' + tr(e.op) + ' · ' + (e.index + 1)}
              onClick={() => reverse(e)}
            >
              {e.applied ? <Undo2 size={14} /> : <Redo2 size={14} />}
              {label}
            </button>
          </div>
        )
      })}
      {entries.length > 10 && (
        <button className="stLink" onClick={() => expand(!all)}>
          {tr(all ? 'Show latest 10' : 'Show all changes')}
        </button>
      )}
    </details>
  )
}
