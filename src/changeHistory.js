import { check } from './data.js'

// Move an operation across the undo cursor only if each intervening
// operation is known to commute. Keep schema changes, merges, filters
// and arbitrary bulk operations in their original order.
function footprint(step) {
  switch (step.op) {
    case 'Edit cell':
      return { rows: [step.row], columns: [step.col] }
    case 'Edit record':
      return { rows: [step.row] }
    case 'Paste cells':
      return { rows: step.ids, columns: step.names }
    case 'Resize column':
      return { width: step.col }
  }
}
function separate(a, b) {
  if (!a || !b) return false
  if (a.width || b.width) return a.width !== b.width
  if (!a.rows.some((id) => b.rows.includes(id))) return true
  return !!(a.columns && b.columns && !a.columns.some((col) => b.columns.includes(col)))
}
function canReverse(areas, cursor, index) {
  for (let i = Math.min(index + 1, cursor); i < Math.max(index, cursor); i++) {
    if (!separate(areas[index], areas[i])) return false
  }
  return true
}
export function reverseAction(steps, cursor, index) {
  check(
    Number.isInteger(index) &&
      index >= 0 &&
      index < steps.length &&
      Number.isInteger(cursor) &&
      cursor >= 0 &&
      cursor <= steps.length,
    'Invalid step',
  )
  check(canReverse(steps.map(footprint), cursor, index), 'Reverse the dependent changes first.')
  const next = steps.slice()
  const [step] = next.splice(index, 1)
  const undo = index < cursor
  next.splice(undo ? cursor - 1 : cursor, 0, step)
  return { steps: next, cursor: cursor + (undo ? -1 : 1) }
}
export function timeline() {
  // Timestamps and display order are local to this editor session.
  // Never read them from a recipe or save row contents in the menu.
  const stamps = new WeakMap()
  let serial = 0,
    last,
    position,
    cached
  return function entries(steps, cursor) {
    if (last === steps && cursor === position) return cached
    last = steps
    position = cursor
    const areas = steps.map(footprint)
    cached = steps
      .map((s, index) => {
        if (!stamps.has(s)) stamps.set(s, { at: Date.now(), serial: ++serial })
        const label = typeof s.col === 'string' ? s.col.slice(0, 120) : undefined
        return {
          ...stamps.get(s),
          index,
          op: s.op,
          label,
          row: Number.isInteger(s.row) ? s.row + 1 : undefined,
          count:
            (Array.isArray(s.ids)
              ? s.ids.length
              : Array.isArray(s.scope?.ids)
                ? s.scope.ids.length
                : 0) || undefined,
          width: s.op === 'Paste cells' ? s.names.length : undefined,
          applied: index < cursor,
          enabled: canReverse(areas, cursor, index),
        }
      })
      .sort((a, b) => b.serial - a.serial)
    return cached
  }
}
