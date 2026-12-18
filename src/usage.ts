import type { Stage } from './usageEvents'
import type { Plan } from './offers'

const preference = 'yepmix-usage-off'
export function privateSignal() {
  return (
    navigator.doNotTrack === '1' ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  )
}
export function allowed() {
  try {
    return !privateSignal() && !localStorage.getItem(preference)
  } catch {
    return false
  }
}
let context: string[] | undefined
const sent = new Set<Stage>()
let queue: [Stage, Plan | ''][] = []
let timer: number | undefined

function clear() {
  clearTimeout(timer)
  timer = undefined
  queue = []
}
export function setUsage(enabled: boolean) {
  clear()
  try {
    if (enabled) localStorage.removeItem(preference)
    else localStorage.setItem(preference, '1')
  } catch {
    context = undefined
  }
}

function flush() {
  const events = queue
  clear()
  if (!context || !events.length || !allowed()) return
  // sendBeacon would attach same-origin cookies. Never send payment cookies or a Referer.
  try {
    void fetch('/api/usage', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([...context, events]),
    }).catch(() => {})
  } catch {
    /* Optional metrics must never break the tool. */
  }
}

// Count each stage once per document, including across React renders and checkout polls.
export function track(event: Stage, plan: Plan | '' = '') {
  if (!context || sent.has(event) || !allowed()) return
  sent.add(event)
  queue.push([event, plan])
  timer ??= window.setTimeout(flush, 4000)
}

// Ref callbacks never inspect the alert message, which may contain user data.
export function toolAlert(node: Element | null) {
  if (node && sent.has('tool_start')) track('process_error')
}

export function startUsage(page: string, lang: string) {
  if (location.origin !== 'https://yepmix.com' || !page || !allowed()) return
  context = [page, lang, window.innerWidth < 768 ? 'small' : 'large']
  const visible = () => {
    if (document.visibilityState === 'visible') track('view')
    else flush()
  }
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('pagehide', flush)
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === preference) clear()
  })
  visible()
}
