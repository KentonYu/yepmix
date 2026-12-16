import { useRef, useState, useEffect } from 'react'
import { rectangle, rangeText, pasteCells } from './cellRange.js'
import { tr } from './i18n'

export function useGridKeys({ data, cols, apply, call, selected, select, open, addColumn, fail }) {
  const section = useRef(),
    pending = useRef(),
    drag = useRef()
  const gesture = useRef(),
    suppress = useRef(false)
  const [cells, mark] = useState()
  const [selecting, mode] = useState(false)
  const box = cells && rectangle(cells.start, cells.end)
  function clearCells() {
    if (cells || selecting) fail('')
    mark(null)
    mode(false)
    gesture.current = null
    manual(null)
    show('')
  }
  function chooseCells(start, end) {
    fail('')
    mark({ start, end })
    manual(null)
    show('')
  }
  function cellEvents(i, j) {
    return {
      'data-in-range':
        (box && i >= box.top && i <= box.bottom && j >= box.left && j <= box.right) || undefined,
      onPointerDown(e) {
        suppress.current = false
        if (e.button !== 0 || e.target.closest('a')) return
        const start = cells && (e.shiftKey || selecting) ? cells.start : [i, j]
        if (cells && !selecting && !e.shiftKey) clearCells()
        gesture.current = { start, down: [i, j] }
        if (e.shiftKey || selecting) {
          suppress.current = true
          chooseCells(start, [i, j])
        }
      },
      onPointerEnter(e) {
        if (!gesture.current || !(e.buttons & 1) || e.pointerType !== 'mouse') return
        const { start, down } = gesture.current
        if (i === down[0] && j === down[1] && !suppress.current) return
        suppress.current = true
        chooseCells(start, [i, j])
      },
      onClickCapture(e) {
        if (suppress.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
          suppress.current = false
        } else if (!e.detail && selecting) {
          e.preventDefault()
          e.stopPropagation()
          chooseCells(cells?.start || [i, j], [i, j])
        }
      },
    }
  }
  function pasteRange(text) {
    try {
      const step = pasteCells(text, data, cols, box)
      pending.current = [step.ids[0] % 25, box.left]
      apply(step)
    } catch (e) {
      fail(tr(e.message))
    }
  }
  function textRange() {
    return rangeText(data.rows, cols, box)
  }
  const [message, show] = useState('')
  const [range, highlight] = useState()
  const [fallback, manual] = useState()
  const at = (i, j) => section.current?.querySelector('[data-cell="' + i + '-' + j + '"]')
  function focus(i, j) {
    const cell = at(i, j)
    const target = cell?.querySelector('button,input')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  useEffect(() => {
    clearCells()
    if (pending.current) focus(...pending.current)
    pending.current = null
    show('')
    manual(null)
  }, [data])
  useEffect(() => {
    function release(event) {
      if (gesture.current && suppress.current && event.type === 'pointerup') {
        const cell = event.target.closest?.('[data-cell]')
        if (cell) focus(...cell.dataset.cell.split('-').map(Number))
      }
      gesture.current = null
      if (!drag.current) return
      if (event.type === 'pointerup' && drag.current.next) select(drag.current.next)
      drag.current = null
      highlight(undefined)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [])
  function startDrag(e, i) {
    if (e.button === 0 && !e.shiftKey && e.pointerType === 'mouse')
      drag.current = { start: i, on: !selected.includes(data.ids[i]), before: selected }
  }
  function extendDrag(e, i) {
    if (!drag.current || !(e.buttons & 1)) return
    const { start, on, before } = drag.current
    const next = new Set(before)
    for (let k = Math.min(start, i); k <= Math.max(start, i); k++) {
      const id = data.ids[k]
      if (on) next.add(id)
      else next.delete(id)
    }
    // Keep the toolbar height fixed until pointerup so it can't move
    // the target row out from under a drag.
    drag.current.next = [...next]
    highlight(next)
  }
  const width = cols.length,
    height = data.rows.length
  function offset(i, j, by) {
    const n = Math.max(0, Math.min(width * height - 1, i * width + j + by))
    return [Math.floor(n / width), n % width]
  }
  function commit(edit, by) {
    const i = data.ids.indexOf(edit.row),
      j = cols.findIndex((c) => c.name === edit.col)
    const [next, col] = offset(i, j, by)
    pending.current = [data.ids[next] % 25, col]
    apply(edit)
  }
  function cancel(edit) {
    const i = data.ids.indexOf(edit.row),
      j = cols.findIndex((c) => c.name === edit.col)
    requestAnimationFrame(() => focus(i, j))
  }
  useEffect(() => {
    manual(null)
    show('')
  }, [selected])
  function copy() {
    call({ type: 'exportSelected', ids: selected, copy: true }, write)
  }
  async function write(text) {
    try {
      await navigator.clipboard.writeText(text)
      show(tr('Copied'))
      manual(null)
    } catch {
      manual(text)
    }
  }
  function keyboard(e) {
    if (
      e.defaultPrevented ||
      e.nativeEvent.isComposing ||
      e.altKey ||
      e.target.closest('dialog,[role=combobox],textarea,input:not([type=checkbox])')
    )
      return
    const cell = e.target.closest('[data-cell]')
    const [i, j] = cell ? cell.dataset.cell.split('-').map(Number) : [0, 0]
    const key = e.key.toLowerCase(),
      ctrl = e.ctrlKey || e.metaKey
    if (key === 'escape' && (cells || selecting)) clearCells()
    else if (cell && key === 'enter' && cells && !selecting) {
      clearCells()
      return
    } else if (ctrl && key === 'f') section.current.querySelector('input[type=search]').focus()
    else if (ctrl && key === 'a') {
      clearCells()
      if (selected.length === data.total) select([])
      else
        call({ type: 'viewIds' }, (ids) => {
          select(ids)
          requestAnimationFrame(() => focus(i, j))
        })
    } else if (ctrl && key === 'z') {
      const next = data.cursor + (e.shiftKey ? 1 : -1)
      if (next >= 0 && next <= data.steps.length) {
        pending.current = [i, j]
        call({ type: 'go', at: next })
      }
    } else if (!ctrl && key === 'c') open({ kind: 'record' })
    else if (!ctrl && key === 'p') addColumn.current?.()
    else if (cell && key === ' ' && !ctrl) open({ kind: 'record', row: data.ids[i] })
    else if (cell && key === 'tab' && !ctrl) {
      const [r, c] = offset(i, j, e.shiftKey ? -1 : 1)
      if (r === i && c === j) return
      clearCells()
      focus(r, c)
    } else if (cell && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      const dx = key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0,
        dy = key === 'arrowup' ? -1 : key === 'arrowdown' ? 1 : 0
      const r = Math.max(0, Math.min(height - 1, i + dy * (ctrl ? height : 1)))
      const c = Math.max(0, Math.min(width - 1, j + dx * (ctrl ? width : 1)))
      if (e.shiftKey && (dx || cells || selecting)) chooseCells(cells?.start || [i, j], [r, c])
      else if (e.shiftKey && dy) {
        select([...new Set([...selected, ...data.ids.slice(Math.min(i, r), Math.max(i, r) + 1)])])
      } else if (selecting) chooseCells([r, c], [r, c])
      else if (cells) clearCells()
      focus(r, c)
    } else return
    e.preventDefault()
  }
  function paste(e) {
    if (e.target.closest('textarea,input:not([type=checkbox]),dialog')) return
    const text = e.clipboardData.getData('text/plain')
    if (!text) return
    const cell = e.target.closest('[data-cell]')
    e.preventDefault()
    if (box && cell) return pasteRange(text)
    const value = text.replace(/\r?\n$/, '')
    if (cell && !/[\t\r\n]/.test(value)) {
      const [i, j] = cell.dataset.cell.split('-').map(Number)
      pending.current = [data.ids[i] % 25, j]
      apply({ op: 'Edit cell', row: data.ids[i], col: cols[j].name, value })
    } else open({ kind: 'paste', text })
  }
  function copyEvent(e) {
    if (
      e.target.closest('textarea,input:not([type=checkbox]),dialog') ||
      !window.getSelection()?.isCollapsed
    )
      return
    const cell = e.target.closest('[data-cell]')
    if (cell && box) {
      e.preventDefault()
      e.clipboardData.setData('text/plain', textRange())
    } else if (selected.length) {
      e.preventDefault()
      copy()
    } else if (cell) {
      e.preventDefault()
      const [i, j] = cell.dataset.cell.split('-').map(Number)
      e.clipboardData.setData('text/plain', data.rows[i][cols[j].j])
    }
  }
  return {
    box,
    selecting,
    cellEvents,
    clearCells,
    toggleMode: () => {
      clearCells()
      mode(!selecting)
    },
    copyRange: () => write(textRange()),
    pasteRange,
    handlers: { ref: section, onKeyDown: keyboard, onCopy: copyEvent, onPaste: paste },
    range,
    startDrag,
    extendDrag,
    commit,
    message,
    copy,
    fallback,
    cancel,
  }
}
