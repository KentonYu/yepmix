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
      files = await loadTables(d.files, d.opts)
      return files.map((s) => s.map((t) => ({ ...describe(t), sheet: t.sheet, name: t.name })))
    }
    case 'start':
      return run(d.view, [], 0, d.col)
    case 'show':
      return show(d)
    case 'step': {
      if (cursor >= 100) throw Error('100 steps')
      result = applyStep(result, d.step)
      prepared = undefined
      history = [...history.slice(0, cursor), d.step]
      cursor++
      return show({ col: d.col, page: d.page })
    }
    case 'go':
      return run(view, history, d.at, d.col)
    case 'save':
      return {
        version: 1,
        headers: files.map((s, i) => s[view.sheets[i]].head),
        steps: history.slice(0, cursor),
      }
    case 'restore': {
      let recipe
      try {
        recipe = JSON.parse(await d.file.text())
      } catch {
        throw Error('Invalid JSON')
      }
      if (
        recipe.version !== 1 ||
        JSON.stringify(recipe.headers) !==
          JSON.stringify(files.map((s, i) => s[view.sheets[i]].head)) ||
        !Array.isArray(recipe.steps) ||
        recipe.steps.some((s) => ['Edit cell', 'Delete rows'].includes(s.op))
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
