import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Globe } from 'lucide-react'

type Choice = { value: string; label: string; lang?: string; disabled?: boolean }
type Props = {
  label: string
  value: string
  options: Choice[]
  onChange: (value: string) => void
  disabled?: boolean
  language?: boolean
}

export function Dropdown({ label, value, options, onChange, disabled, language }: Props) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: '', time: 0 })
  const [active, setActive] = useState<number | null>(null)
  const selected = options.findIndex((o) => o.value === value)
  const first = options.findIndex((o) => !o.disabled)
  const unavailable = disabled || first === -1
  const open = !unavailable && active !== null
  const initial = selected >= 0 && !options[selected].disabled ? selected : first
  const index = active !== null && options[active] && !options[active].disabled ? active : initial

  function close() {
    typed.current.text = ''
    setActive(null)
  }

  function choose(i: number) {
    const option = options[i]
    if (!option || option.disabled) return
    close()
    trigger.current?.focus({ preventScroll: true })
    if (option.value !== value) onChange(option.value)
  }

  // Render outside scrolling tables and sticky headers. Anchor to the trigger
  // while scrolling and open upwards when the space below is too small.
  useLayoutEffect(() => {
    if (!open) return
    const button = trigger.current!
    const list = menu.current!
    function position() {
      const r = button.getBoundingClientRect()
      const gap = 6,
        edge = 10
      const width = document.documentElement.clientWidth
      const height = window.innerHeight
      if (r.bottom < 0 || r.top > height || button.matches(':disabled')) {
        close()
        return
      }
      list.style.minWidth = Math.min(width - 2 * edge, Math.max(168, r.width)) + 'px'
      const below = height - r.bottom - edge - gap,
        above = r.top - gap - edge
      const up = below < Math.min(320, list.scrollHeight + 2) && above > below
      list.style.maxHeight = Math.min(320, Math.max(0, up ? above : below)) + 'px'
      const left = language ? r.right - list.offsetWidth : r.left
      list.style.left = Math.max(edge, Math.min(left, width - list.offsetWidth - edge)) + 'px'
      list.style.top = (up ? r.top - gap - list.offsetHeight : r.bottom + gap) + 'px'
    }
    function outside(event: Event) {
      if (!button.contains(event.target as Node) && !list.contains(event.target as Node)) close()
    }
    function scroll(event: Event) {
      if (event.target !== list) position()
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(button)
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', position)
    window.addEventListener('blur', close)
    return () => {
      observer.disconnect()
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', position)
      window.removeEventListener('blur', close)
    }
  }, [open, language, options.length])

  useLayoutEffect(() => {
    const list = menu.current
    if (!open || !list) return
    const row = list.children[index] as HTMLElement
    const top = row.offsetTop - 5,
      bottom = row.offsetTop + row.offsetHeight + 5
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight
  }, [open, index])

  function keyboard(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Tab') {
      close()
      return
    }
    if (e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
    if (e.key === 'Escape' && !open) return
    if (e.key === 'Escape') close()
    else if (e.key === 'Enter' || e.key === ' ') {
      if (open) choose(index)
      else setActive(initial)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const step = e.key === 'ArrowDown' ? 1 : -1
      let next = index + step
      while (options[next]?.disabled) next += step
      setActive(open && options[next] ? next : index)
    } else if (e.key === 'Home') setActive(first)
    else if (e.key === 'End') setActive(options.findLastIndex((o) => !o.disabled))
    else if (e.key.length === 1 && !e.altKey) {
      const now = Date.now(),
        letter = e.key.toLowerCase()
      const previous = now - typed.current.time < 700 ? typed.current.text : ''
      const text = previous === letter ? letter : previous + letter
      typed.current = { text, time: now }
      for (let n = 0; n < options.length; n++) {
        const i = (index + n + (text.length === 1 ? 1 : 0)) % options.length
        const o = options[i]
        if (!o.disabled && o.label.toLowerCase().startsWith(text)) {
          setActive(i)
          break
        }
      }
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={language ? 'dropdown language' : 'dropdown'}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + index : undefined}
        disabled={unavailable}
        onKeyDown={keyboard}
        onClick={(e) => {
          e.currentTarget.focus({ preventScroll: true })
          if (open) close()
          else setActive(initial)
        }}
        onBlur={close}
      >
        {language && <Globe className="dropdownGlobe" size={16} aria-hidden="true" />}
        <span className="dropdownText" lang={options[selected]?.lang}>
          {options[selected]?.label}
        </span>
        <ChevronDown className="dropdownChevron" size={16} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            role="listbox"
            aria-label={label}
            className="dropdownMenu"
            ref={menu}
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((option, i) => (
              <div
                key={option.value}
                role="option"
                aria-selected={i === selected}
                aria-disabled={option.disabled || undefined}
                lang={option.lang}
                id={id + '-' + i}
                data-active={i === index || undefined}
                onClick={() => choose(i)}
              >
                <span>{option.label}</span>
                {i === selected && <Check size={16} strokeWidth={2.3} aria-hidden="true" />}
              </div>
            ))}
          </div>,
          trigger.current?.closest('dialog') ?? document.body,
        )}
    </>
  )
}
