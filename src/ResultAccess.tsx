import { track } from './usage'
import { useEffect, useState, type ReactNode } from 'react'
import { LockKeyhole } from 'lucide-react'
import { checkResult, type Identity } from './download'
import { tr } from './i18n'
import { price, checkoutTest } from './mode'

// Prefix lengths so [ab,c] and [a,bc] can never share the same input.
export function sourceFiles(files: Blob[]) {
  return new Blob([JSON.stringify(files.map((f) => f.size)), ...files])
}

type State = 'checking' | 'locked' | 'open' | 'failed'

// Only supply a source after processing has succeeded. It must be stable across
// renders. Changing the underlying data hides the old result synchronously.
export function useResultAccess(
  file?: Blob,
  sample = false,
  sep = '',
  column = 0,
  legacy?: import('./batches').LegacyInput,
) {
  const identity: Identity = { file, sample, sep, column }
  const [status, set] = useState<{
    file: Blob
    sep: string
    column: number
    state: State
    retry: () => void
  }>()
  useEffect(() => {
    if (!file || sample || checkoutTest) {
      set(undefined)
      return
    }
    let active = true
    const valid = () => active
    function run(interactive = false) {
      if (!file || !valid()) return
      const update = (state: State) => {
        if (active) set({ file, sep, column, state, retry: () => run(true) })
      }
      if (!interactive) update('checking')
      void checkResult({ file, sep, column, legacy, valid, interactive, update }).catch(() =>
        update('failed'),
      )
    }
    run()
    return () => {
      active = false
    }
  }, [file, sep, column, sample])
  const state =
    !file || sample || checkoutTest
      ? 'open'
      : status?.file === file && status.sep === sep && status.column === column
        ? status.state
        : 'checking'
  const full = state === 'open'
  function gate(preview?: ReactNode) {
    if (full) return null
    if (state === 'checking') return <p role="status">{tr('Checking access…')}</p>
    return (
      <div className="resultLock">
        {preview}
        <strong>
          {tr(state === 'failed' ? 'Could not check access' : 'No free results left this month')}
        </strong>
        <p>
          {tr(
            state === 'failed'
              ? 'Check your connection and enable browser storage. Your preview is still here.'
              : 'Unlock to view, copy and download the full result.',
          )}
        </p>
        <button className="btn primary" type="button" onClick={() => {
          if (state === 'locked') track('unlock_click')
          status?.retry()
        }}>
          <LockKeyhole size={16} />
          {state === 'failed' ? tr('Check again') : tr('Unlock full result') + ' · ' + price()}
        </button>
        {state === 'locked' && (
          <small>
            {tr('24-hour pass')} {price('day')} · Pro {price('month')}
            {tr('/month')}
          </small>
        )}
      </div>
    )
  }
  return { full, gate, identity }
}
