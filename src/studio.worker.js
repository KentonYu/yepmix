import { crossPlan, crossView, crossCSV } from './crossMatch.js'
import { browse, reviewPlan, rowSpecific, groupCSV } from './duplicateReview.js'
import { matchGroups } from './duplicateMatch.js'
import { validateRows, validationCSV } from './validation.js'
import {
  loadTables,
  processTables,
  parts,
  summary,
  encode,
  archive,
  applyStep,
  outputName,
} from './studio.js'
let review, cross
let prepared,
  files,
  result,
  view,
  history = [],
  cursor = 0
function describe(t) {
  return { head: t.head, count: t.rows.length, header: t.header !== false }
}
function show({ query = '', page = 0, col }) {
  const q = query.toLowerCase()
  const indexes = []
  for (const [i, row] of result.rows.entries())
    if (!q || row.some((s) => s.toLowerCase().includes(q))) indexes.push(i)
  const current = Math.min(page, Math.max(0, Math.ceil(indexes.length / 25) - 1))
  const ids = indexes.slice(current * 25, current * 25 + 25)
  return {
    ...describe(result),
    manual: history.slice(0, cursor).some(rowSpecific),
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
    stats: summary(result, result.head.includes(col) ? col : result.head[0]),
    cursor,
    steps: history.map((s) => s.op),
  }
}
function run(opts, steps, at, col) {
  const tables = files.map((s, i) => s[opts.sheets[i]])
  const next = processTables(tables, opts, steps.slice(0, at))
  prepared = undefined
  review = undefined
  result = next
  view = opts
  history = steps
  cursor = at
  return show({ col })
}
async function handle(d) {
  if (d.type === 'load' || d.type === 'plan') prepared = undefined
  switch (d.type) {
    case 'load': {
      cross = undefined
      files = await loadTables(d.files, d.opts)
      return files.map((s) => s.map((t) => ({ ...describe(t), sheet: t.sheet, name: t.name })))
    }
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
    case 'start':
      cross = undefined
      return run(d.view, [], 0, d.col)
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
      result = applyStep(result, d.step)
      review = undefined
      prepared = undefined
      history = [...history.slice(0, cursor), d.step]
      cursor++
      return show({ col: d.col, page: d.page })
    }
    case 'go':
      return run(view, history, d.at, d.col)
    case 'save': {
      if (history.slice(0, cursor).some(rowSpecific)) throw Error('Invalid step')
      const recipe = {
        version: 1,
        headers: files.map((s, i) => s[view.sheets[i]].head),
        steps: history.slice(0, cursor),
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
        JSON.stringify(recipe.headers) !==
          JSON.stringify(files.map((s, i) => s[view.sheets[i]].head)) ||
        !Array.isArray(recipe.steps) ||
        recipe.steps.some(
          (s) => !s || rowSpecific(s) || ['Edit cell', 'Delete rows'].includes(s.op),
        )
      )
        throw Error('Check columns')
      return run(view, recipe.steps, recipe.steps.length, d.col)
    }
    case 'plan': {
      const groups = parts(result, d.opts)
      // Validate and prepare every output before exposing any checkout.
      prepared = new Blob([await archive(result, d.opts, groups)], { type: 'application/zip' })
      return {
        groups: groups.map((g) => ({ name: outputName(g, d.opts), count: g.rows.length })),
        snapshot: new Blob([JSON.stringify([result.prefix, result.head, result.rows])]),
      }
    }
    case 'export':
      if (!d.split) return encode(result, d.opts)
      if (!prepared) throw Error('Preview files')
      return prepared
  }
}
self.onmessage = async ({ data }) => {
  try {
    const output = await handle(data)
    postMessage({ output }, output instanceof Uint8Array ? [output.buffer] : [])
  } catch (e) {
    postMessage({ error: e.message })
  }
}
