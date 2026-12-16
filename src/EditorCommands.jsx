import { useEffect, useRef, useState } from 'react'
import { Command, Search } from 'lucide-react'
import { tr } from './i18n'
import { Sheet } from './Records.jsx'

function Commands({ items, close }) {
  const [query, write] = useState('')
  const [index, focus] = useState(0)
  const list = useRef()
  const words = query.toLowerCase().trim().split(/\s+/)
  const rank = ([label]) => {
    const text = tr(label).toLowerCase(),
      term = words.join(' ')
    return text === term ? 0 : text.startsWith(term) ? 1 : 2
  }
  const matches = items
    .filter(([label]) => words.every((word) => tr(label).toLowerCase().includes(word)))
    .sort((a, b) => rank(a) - rank(b))
  useEffect(() => {
    list.current.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])
  function run(i) {
    if (!matches[i]) return
    close()
    requestAnimationFrame(matches[i][1])
  }
  function keys(e) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      run(index)
    }
    if (matches.length && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      focus((index + (e.key === 'ArrowUp' ? -1 : 1) + matches.length) % matches.length)
    }
  }
  return (
    <Sheet title={tr('Commands')} close={close}>
      <div className="stSheetBody stCommands">
        <label className="stSearch">
          <Search size={16} />
          <input
            role="combobox"
            aria-controls="command-items"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-activedescendant={matches.length ? 'command-' + index : undefined}
            autoComplete="off"
            data-start=""
            placeholder={tr('Search actions')}
            aria-label={tr('Search actions')}
            value={query}
            onChange={(e) => {
              focus(0)
              write(e.target.value)
            }}
            onKeyDown={keys}
          />
        </label>
        {!matches.length && <small role="status">{tr('No results')}</small>}
        <div ref={list} id="command-items" role="listbox" aria-label={tr('Commands')}>
          {matches.map(([label], i) => (
            <button
              type="button"
              key={label}
              tabIndex={-1}
              role="option"
              id={'command-' + i}
              aria-selected={index === i}
              onPointerMove={() => focus(i)}
              onClick={() => run(i)}
            >
              {tr(label)}
              {label === 'New collection' && <kbd aria-hidden="true">N</kbd>}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  )
}

export default function EditorCommands({ busy, newTable, items }) {
  const [opened, open] = useState(false)
  useEffect(() => {
    function shortcut(e) {
      if (
        busy ||
        e.repeat ||
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.shiftKey ||
        document.querySelector('dialog[open]') ||
        e.target.closest(
          'input,textarea,select,[contenteditable],[role=combobox][aria-expanded=true]',
        )
      )
        return
      const key = e.key.toLowerCase(),
        ctrl = e.ctrlKey || e.metaKey
      if (ctrl && key === 'k') open(true)
      else if (!ctrl && key === 'n') newTable()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [busy, newTable])
  return (
    <>
      <button className="stBtn stLaunch" aria-label={tr('Commands')} onClick={() => open(true)}>
        <Command size={15} />
        {tr('Commands')}
        <kbd>Ctrl / ⌘ K</kbd>
      </button>
      {opened && <Commands items={items} close={() => open(false)} />}
    </>
  )
}
