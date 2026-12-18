import {
  carryProperties,
  exportColumns,
  columnChecks,
  manageColumns,
  suggestions,
} from './columnSchema.js'
import {
  listCollections,
  readCollection,
  saveCollection,
  cloneCollection,
  organizeCollection,
  commitCollections,
  locationOf,
} from './localCollections.js'
import { transferCollection } from './collectionTransfer.js'
import { timeline, reverseAction } from './changeHistory.js'
import { mappedImport } from './importMapping.js'
import { planUpdate, updatedTable } from './tableUpdate.js'
import { recordOps, pastePreview, mergeOptions, selectedTable } from './recordOps.js'
import { columnStats } from './columnStats.js'
import { exportRows } from './exportRows.js'
import { contactCards, guessContacts } from './contactCards.js'
import { rowIds } from './filterRows.js'
import { editTable } from './bulkEdit.js'
import { usesPattern, isTableEdit } from './editOptions.js'
import { crossPlan, crossView, crossCSV } from './crossMatch.js'
import { csvFile, browse, reviewPlan, rowSpecific, groupCSV } from './duplicateReview.js'
import { matchGroups } from './duplicateMatch.js'
import { validateRows, validationCSV } from './validation.js'
import {
  validate,
  loadTables,
  processTables,
  parts,
  summary,
  encode,
  archive,
  applyStep,
  outputName,
} from './studio.js'
import { diffPlan, diffView, diffCsv } from './diffRows.js'
import { startDates, markDates, dateColumns } from './recordDates.js'
let editor = false
const times = new WeakMap()
function timeOf(step) {
  if (!times.has(step)) times.set(step, Date.now())
  return times.get(step)
}
const entries = timeline()
let review, cross, comparison
let prepared,
  files,
  result,
  view,
  history = [],
  cursor = 0
function describe(t) {
  return { head: t.head, types: t.types, count: t.rows.length, header: t.header !== false }
}
let indexes, scope
function task({ head, rows, types }, scope, step, preview) {
  const table = { head, rows, types }
  if (!usesPattern(scope, step))
    return step ? editTable(table, step, preview) : rowIds(table, scope)
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./edit.worker.js', import.meta.url), { type: 'module' })
    const done = ({ error, output }) => {
      clearTimeout(timer)
      worker.terminate()
      if (error) reject(Error(error))
      else resolve(output)
    }
    const timer = setTimeout(
      () => done({ error: 'Pattern took too long. Try a simpler expression.' }),
      8000,
    )
    worker.onmessage = ({ data }) => done(data)
    worker.onerror = (e) => {
      e.preventDefault()
      done({ error: 'Check the regular expression.' })
    }
    worker.postMessage({ table, scope, step, preview })
  })
}
let cancelScript
function scriptTask({ code, preview, ids }) {
  if (!editor || !indexes.length || !code || code.length > 64000) throw Error('Invalid step')
  const selected = ids?.length ? new Set(ids) : null
  const active = selected ? indexes.filter((id) => selected.has(id)) : indexes
  if (!active.length || (selected && active.length !== selected.size)) throw Error('Invalid step')
  const target = preview ? active.slice(0, 5) : active
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./script.worker.js', import.meta.url), { type: 'module' })
    const done = ({ error, output }) => {
      clearTimeout(timer)
      cancelScript = undefined
      worker.terminate()
      if (error) reject(Error(error))
      else resolve(output)
    }
    const timer = setTimeout(() => done({ error: 'Script timed out.' }), preview ? 8000 : 25000)
    cancelScript = () => done({ error: 'Script canceled.' })
    worker.onerror = (event) => {
      event.preventDefault()
      done({ error: 'Script failed.' })
    }
    worker.onmessage = ({ data }) => done(data)
    worker.postMessage({
      head: result.head,
      types: result.types,
      rows: target.map((i) => result.rows[i]),
      ids: target,
      code,
      preview,
    })
  })
}
async function apply(t, step) {
  const at = timeOf(step)
  const next = await change(t, step)
  return markDates(t, next, step, at)
}
async function change(t, step) {
  if (step.op === 'Run JavaScript') {
    const rows = t.rows.slice()
    for (const [id, changes] of step.patches) {
      rows[id] = rows[id].slice()
      for (const [j, text] of changes) rows[id][j] = text
    }
    return validate({ ...t, rows })
  }
  if (step.op === 'Filter' && step.scope) {
    const ids = await task(t, step.scope)
    return { ...t, rows: ids.map((i) => t.rows[i]) }
  }
  if (!isTableEdit(step)) return applyStep(t, step)
  const out = await task(t, step.scope, step, false)
  carryProperties(t, out, step.op)
  return validate({ ...t, ...out })
}
function manual(step) {
  return (
    recordOps.includes(step.op) ||
    rowSpecific(step) ||
    !!step.scope?.ids ||
    ['Run JavaScript', 'Edit cell', 'Delete rows'].includes(step.op)
  )
}
async function show({
  query = scope?.query ?? '',
  page = 0,
  col,
  filter = scope?.filter,
  order = scope?.order,
  refresh = false,
}) {
  if (refresh || !indexes || scope.query !== query) {
    const next = { query, filter, order, asOf: Date.now() }
    indexes = await task(result, next)
    scope = next
  }
  const current = Math.min(page, Math.max(0, Math.ceil(indexes.length / 25) - 1))
  const ids = indexes.slice(current * 25, current * 25 + 25)
  return {
    ...describe(result),
    importSummary: result.importSummary,
    dates: result.dates && ids.map((i) => result.dates[i]),
    properties: result.properties,
    update: result.updateLog && {
      updated: result.updateLog.updated,
      added: result.updateLog.added,
    },
    manual: history.slice(0, cursor).some(manual),
    scope,
    merge: result.lastMerge && {
      removed: result.lastMerge.removed,
      changes: result.lastMerge.changes,
    },
    reports: result.validations?.map((r) => r.summary) ?? [],
    query,
    page: current,
    ids,
    rows: ids.map((i) => result.rows[i]),
    total: indexes.length,
    statsCol: result.head.includes(col) ? col : result.head[0],
    stats: summary(result, result.head.includes(col) ? col : result.head[0]),
    cursor,
    steps: history.map((s) => s.op),
    changes: entries(history, cursor),
  }
}
async function run(opts, steps, at, col) {
  const tables = files.map((s, i) => s[opts.sheets[i]])
  const base = opts.updateBase
  let next = base == null ? processTables(tables, opts, []) : tables[base]
  if (editor) next = startDates(next, timeOf(opts), opts.mapping)
  for (const [index, step] of steps.slice(0, at).entries()) {
    if (step.op === 'Update from file') {
      if (index !== 0 || tables.length !== 2 || base == null || step.base !== base)
        throw Error('Invalid step')
      next = markDates(
        next,
        validate(updatedTable(next, tables[1 - base], step)),
        step,
        timeOf(step),
      )
    } else next = await apply(next, step)
  }
  scope = indexes = undefined
  prepared = undefined
  review = undefined
  result = next
  view = opts
  history = steps
  cursor = at
  return show({ col })
}
// Hash a canonical local row set, independent of the serialization format.
// Never send the snapshot to the payment API.
function exportResult(t, bytes, opts = {}) {
  const contacts =
    opts.format === 'vcf' && JSON.stringify(opts.contacts) !== JSON.stringify(guessContacts(t.head))
      ? opts.contacts
      : undefined
  return {
    bytes,
    identity: {
      file: new Blob([JSON.stringify([t.head, t.rows, t.types, t.prefix, contacts])]),
      sep: 'table-v1',
    },
  }
}
async function handle(d) {
  if (d.type === 'load' || d.type === 'plan') prepared = undefined
  switch (d.type) {
    case 'directory':
      return listCollections()
    case 'saveCollection':
      return saveCollection(result, d.saved, d.location, d.existing)
    case 'cloneCollection':
      return cloneCollection(d.target, d.location, d.rows, d.filters)
    case 'organizeCollection':
      return organizeCollection(d.target, d.location)
    case 'deleteCollections':
      return commitCollections({ remove: d.remove })
    case 'targetHead':
      return (await readCollection(d.entry)).table.head
    case 'previewTransfer':
      return transferCollection(result, d, true)
    case 'transfer': {
      const { entry, target, ready, blocked, original } = await transferCollection(result, d, false)
      if (!original) return { target, ready, blocked }
      files = [[{ ...original, name: entry.name }]]
      const data = await run({ sheets: [0] }, [], 0, original.head[0])
      return { entry, target, ready, blocked, data, saved: d.saved, snapshot: new Blob([JSON.stringify([original.head,original.rows])]) }
    }
    case 'openCollection': {
      const entry = d.entry || locationOf(d.draft)
      const { table, saved } = d.entry
        ? await readCollection(entry)
        : { table: { head: [d.draft.first.trim()], rows: [] }, saved: [] }
      validate(table)
      editor = true
      files = [[{ ...table, name: entry.name }]]
      cross = comparison = undefined
      const data = await run({ sheets: [0] }, [], 0, table.head[0])
      return { data, saved, entry, snapshot: new Blob([JSON.stringify([table.head,table.rows])]) }
    }
    case 'load': {
      editor = !!d.editor
      cross = comparison = undefined
      files = await loadTables(d.files, d.opts)
      return files.map((s) =>
        s.map((t) => ({
          ...describe(t),
          sheet: t.sheet,
          name: t.name,
          ...(d.editor
            ? {
                guesses: suggestions(t),
                samples: t.head.map((_, j) =>
                  t.rows
                    .slice(0, 3)
                    .map((r) => r[j].slice(0, 50))
                    .filter(Boolean)
                    .join(' · '),
                ),
              }
            : {}),
        })),
      )
    }
    case 'importIssues':
      return mappedImport(
        files.map((s, i) => s[d.sheets[i]]),
        d.mapping,
        'report',
      ).preview.report
    case 'previewImport': {
      const { table, preview } = mappedImport(
        files.map((s, i) => s[d.sheets[i]]),
        d.mapping,
        true,
      )
      validate(table)
      return preview
    }
    case 'diff': {
      const sources = files.map((s, i) => s[d.sheets[i]])
      if (d.reverse) sources.reverse()
      comparison = diffPlan(sources[0], sources[1], d.opts)
      return diffView(comparison, d)
    }
    case 'diffPage':
      return diffView(comparison, d)
    case 'diffCsv':
      return diffCsv(comparison, d.output)
    case 'cross': {
      const next = crossPlan(
        files.map((s, i) => s[d.sheets[i]]),
        d.step,
      )
      const out = crossView(next, d.state)
      cross = next
      return out
    }
    case 'crossView':
      return crossView(cross, d.state)
    case 'crossCSV':
      return crossCSV(cross, d.state, d.source, d.kind)
    case 'mergeSelection':
      return mergeOptions(result, d.ids, d.primary, d.page)
    case 'pastePreview':
      return pastePreview(result, d.text, d.header)
    case 'exportSelected': {
      const selected = selectedTable(result, d.ids, indexes)
      const t = exportColumns(selected, { visibleOnly: d.copy || d.visibleOnly })
      const bytes = await encode(t, {
        format: d.copy ? 'csv' : d.format,
        delimiter: d.copy ? '\t' : ',',
        header: !d.copy,
      })
      return d.copy ? new TextDecoder().decode(bytes) : exportResult(t, bytes)
    }
    case 'suggestions':
      return suggestions(result)
    case 'checkColumns':
      return columnChecks(manageColumns(result, d.columns), true)
    case 'previewUpdate': {
      const t = files.map((s, i) => s[d.sheets[i]])
      const base = d.step.base
      const plan = planUpdate(t[base], t[1 - base], d.step)
      if (plan.table) validate(plan.table)
      if (d.report) return plan.report()
      const { summary, extra, examples, issues, count } = plan
      return { summary, extra, examples, issues, count }
    }
    case 'updateLog':
      if (!result.updateLog) throw Error('Check columns')
      return result.updateLog.log
    case 'start':
      cross = undefined
      return run(d.view, d.update ? [d.update] : [], d.update ? 1 : 0, d.col)
    case 'script': {
      const { patches, ...summary } = await scriptTask(d)
      if (!d.preview && patches.length)
        summary.next = await handle({
          type: 'step',
          step: { op: 'Run JavaScript', patches },
          col: d.col,
        })
      return summary
    }
    case 'previewEdit':
      return task(result, d.step.scope, d.step, true)
    case 'columnStats':
      return columnStats(result, indexes, d)
    case 'viewIds':
      return indexes
    case 'filteredCSV': {
      const selected = exportColumns(result, d)
      const out = csvFile(selected.head)
      for (const id of indexes) out.add(selected.rows[id])
      return exportResult(
        { ...selected, rows: indexes.map((id) => selected.rows[id]) },
        out.finish(),
      )
    }
    case 'show':
      return show(d)
    case 'review': {
      const { keys, algorithm, skip, fold, threshold, auto, omit, rules, partial } = d.step
      const signature = JSON.stringify([
        keys,
        algorithm,
        skip,
        fold,
        threshold,
        auto,
        omit,
        rules,
        partial,
      ])
      const groups = review?.signature === signature ? review.groups : matchGroups(result, d.step)
      const plan = reviewPlan(result, d.step, groups)
      review = { groups, plan, signature }
      return browse(result, plan, d.view)
    }
    case 'groups':
      if (!review) throw Error('Check columns')
      return groupCSV(result, review.plan)
    case 'changes':
      if (!result.lastMerge) throw Error('Check rows')
      return result.lastMerge.log
    case 'check':
      return validateRows(result, d.step, true)
    case 'report':
      return validationCSV(result.validations, d.index)
    case 'step': {
      if (cursor >= 100) throw Error('100 steps')
      result = await apply(result, d.step)
      if (d.step.op !== 'Resize column') scope = indexes = undefined
      review = undefined
      prepared = undefined
      history = [...history.slice(0, cursor), d.step]
      cursor++
      return show({ col: d.col, page: d.page })
    }
    case 'reverse': {
      const next = reverseAction(history, cursor, d.index)
      return run(view, next.steps, next.cursor, d.col)
    }
    case 'go':
      return run(view, history, d.at, d.col)
    case 'save': {
      if (history.slice(0, cursor).some(manual)) throw Error('Invalid step')
      const recipe = {
        version: 1,
        updateBase: view.updateBase,
        mapping: view.mapping,
        headers: files.map((s, i) => s[view.sheets[i]].head),
        steps: history
          .slice(0, cursor)
          .map((s) => (s.scope ? { ...s, scope: { ...s.scope, asOf: undefined } } : s)),
      }
      const file = new Blob([JSON.stringify(recipe)], { type: 'application/json' })
      if (file.size > 1024 ** 2)
        throw Error('Steps exceed 1 MiB. Shorten long lists or save fewer steps.')
      return file
    }
    case 'restore': {
      let recipe
      try {
        recipe = JSON.parse(await d.file.text())
      } catch {
        throw Error('Invalid JSON')
      }
      if (
        recipe?.version !== 1 ||
        recipe.updateBase !== view.updateBase ||
        JSON.stringify(recipe.mapping) !== JSON.stringify(view.mapping) ||
        JSON.stringify(recipe.headers) !==
          JSON.stringify(files.map((s, i) => s[view.sheets[i]].head)) ||
        !Array.isArray(recipe.steps) ||
        recipe.steps.some((s) => !s || manual(s))
      )
        throw Error('Check columns')
      if (recipe.steps.length > 100) throw Error('100 steps')
      // Freeze relative cutoffs for undo and redo within this import.
      const asOf = Date.now()
      const steps = recipe.steps.map((s) => (s.scope ? { ...s, scope: { ...s.scope, asOf } } : s))
      return run(view, steps, steps.length, d.col)
    }
    case 'plan': {
      const source = exportColumns(result, d.opts)
      const groups = parts(source, d.opts)
      // Validate and prepare every output before exposing any checkout.
      prepared = new Blob([await archive(source, d.opts, groups)], { type: 'application/zip' })
      return {
        groups: groups.map((g) => ({ name: outputName(g, d.opts), count: g.rows.length })),
        snapshot: new Blob([
          JSON.stringify([
            source.prefix,
            source.head,
            source.rows,
            ...(source.types ? [source.types] : []),
          ]),
        ]),
      }
    }
    case 'export':
      if (!d.split && d.opts.range) {
        const includeDates = d.opts.includeDates && result.dates && d.opts.format !== 'vcf'
        const table = exportRows(
          includeDates ? dateColumns(result) : result,
          indexes,
          scope,
          d.opts,
          d.ids,
        )
        return exportResult(
          table,
          d.opts.format === 'vcf'
            ? contactCards(table, d.opts.contacts)
            : await encode(table, d.opts),
          d.opts,
        )
      }
      if (!d.split) {
        const table = exportColumns(result, d.opts)
        return exportResult(table, await encode(table, d.opts))
      }
      if (!prepared) throw Error('Preview files')
      return prepared
  }
}
self.onmessage = async ({ data }) => {
  if (data.type === 'cancelScript') {
    cancelScript?.()
    return
  }
  try {
    const reply = await handle(data)
    const output = reply?.identity ? reply.bytes : reply
    postMessage(
      { output, identity: reply?.identity },
      output instanceof Uint8Array ? [output.buffer] : [],
    )
  } catch (e) {
    postMessage({ error: e.message })
  }
}
