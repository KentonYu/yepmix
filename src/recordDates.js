import { dateValue } from './dateValue.js'
import { activeFields } from './importSettings.js'
import { uniqueName } from './data.js'

export function startDates(t, at, mapping) {
  if (t.dates?.length === t.rows.length) return t
  const j =
    mapping && Number.isInteger(mapping.created)
      ? activeFields(mapping).indexOf(mapping.created)
      : -1
  return { ...t, dates: t.rows.map((row) => [j < 0 ? at : (dateValue(row[j]) ?? at), at]) }
}

// A reshape can supply parent indexes. Sorting, filtering and deleting
// normally retain the original arrays. Cell updates keep their positions.
export function markDates(before, out, step, at) {
  if (!before.dates) return out
  const { origins, ...t } = out
  const { op } = step
  const same = [
    'Manage columns',
    'Rename column',
    'Resize column',
    'Move left',
    'Move right',
    'Remove column',
    'Add column',
  ].includes(op)
  const byRow =
    !origins &&
    (op === 'Sort' ||
      op === 'Duplicates' ||
      op === 'Delete rows' ||
      op === 'Filter' ||
      op === 'Data validation')
      ? new Map(before.rows.map((r, i) => [r, i]))
      : null
  let keep
  if (op === 'Merge selected' && step.remove) {
    const removed = new Set(step.ids)
    keep = before.rows.map((_, i) => i).filter((i) => i === step.row || !removed.has(i))
  }
  const dates = t.rows.map((r, i) => {
    const id = origins?.[i] ?? keep?.[i] ?? byRow?.get(r) ?? i
    if (op === 'Group and count' || !before.dates[id]) return [at, at]
    const prior = before.rows[id]
    const [created, updated] = before.dates[id]
    if (
      same ||
      prior === r ||
      (prior.every((s, j) => s === r[j]) && !r.slice(prior.length).some(Boolean))
    )
      return before.dates[id]
    return [created, Math.max(updated, at)]
  })
  return { ...t, dates }
}
export function dateColumns(t) {
  const head = [...t.head, uniqueName(t.head, 'Created At'), uniqueName(t.head, 'Updated At')]
  const types = [...(t.types || t.head.map(() => null)), 'Date and time', 'Date and time']
  return {
    ...t,
    head,
    types,
    rows: t.rows.map((row, i) => [...row, ...t.dates[i].map((ms) => new Date(ms).toISOString())]),
  }
}
