import { rowIds } from './filterRows.js'
import { editTable } from './bulkEdit.js'

// An expensive user pattern can be stopped without losing the editor's copy.
self.onmessage = ({ data: { table, scope, step, preview } }) => {
  try {
    postMessage({ output: step ? editTable(table, step, preview) : rowIds(table, scope) })
  } catch (e) {
    postMessage({ error: e.message })
  }
}
