import { rowIds } from './filterRows.js'
import { selectedTable } from './recordOps.js'
import { exportColumns } from './columnSchema.js'
import { check } from './data.js'
import { dateValue } from './dateValue.js'
import { asBoolean } from './columnTypes.js'

import { exportWindow } from './exportWindow.js'
function formatValues(t) {
  if (!t.types) return t
  const rows = t.rows.map((r) =>
    r.map((s, j) => {
      if (!s.trim()) return s
      if (t.types[j] === 'Checkbox') {
        const value = asBoolean(s, !!t.properties?.[j]?.aliases)
        if (value !== undefined) return value ? 'TRUE' : 'FALSE'
      }
      if (t.types[j] === 'Date and time' && s.length > 10) {
        const utc = dateValue(s)
        if (utc !== undefined) return new Date(utc).toISOString()
      }
      return s
    }),
  )
  return { ...t, rows }
}
export function exportRows(table, indexes, scope, opts, ids) {
  let t = table
  const sorted = opts.sorted && scope.order
  if (opts.range === 'selected') {
    t = selectedTable(table, ids, sorted ? indexes : [...indexes].sort((a, b) => a - b))
  } else if (opts.range === 'matches') {
    const order = sorted ? indexes : [...indexes].sort((a, b) => a - b)
    check((scope.filter || scope.query) && order.length, 'Check rows')
    t = { ...table, rows: order.map((i) => table.rows[i]) }
  } else {
    check(opts.range === 'all', 'Check rows')
    const order = sorted ? rowIds(table, { order: scope.order }) : null
    if (opts.format === 'csv' && (opts.offset || opts.maxCount)) {
      const { error, start, count } = exportWindow(table.rows.length, opts)
      if (error) throw Error(error)
      t = {
        ...table,
        rows: order
          ? order.slice(start, start + count).map((i) => table.rows[i])
          : table.rows.slice(start, start + count),
      }
    } else if (order) t = { ...table, rows: order.map((i) => table.rows[i]) }
  }
  t = exportColumns(t, opts)
  return opts.format === 'csv' && opts.standard ? formatValues(t) : t
}
