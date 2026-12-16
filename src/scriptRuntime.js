import variant from '@jitl/quickjs-singlefile-cjs-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { asBoolean, validType } from './columnTypes.js'

// The guest sees JSON strings only. No host functions, module loader or handles
// to browser objects are installed in the QuickJS context.
const setup = `
const scriptCache = Object.create(null)
const messages = []
const console = { log(...args) {
  if (messages.length < 50)
    messages.push(args.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ').slice(0,500))
} }
async function processItem(text) {
  const value = await runOnItem(JSON.parse(text))
  if (value == null) return '[]'
  if (typeof value !== 'object' || ![null,Object.prototype].includes(Object.getPrototypeOf(value)))
    throw Error('Return an object or null.')
  const pairs = Object.entries(value)
  for (const [key, field] of pairs) {
    if (field !== null && typeof field !== 'string' && typeof field !== 'boolean' &&
        !Number.isFinite(field) && !(field instanceof Date && Number.isFinite(field.getTime())))
      throw Error('Invalid value for ' + key)
  }
  return JSON.stringify(pairs)
}`

const excerpt = (text) => (text.length > 500 ? text.slice(0, 500) + '…' : text)
function read(type, text) {
  if (type === 'Number' || type === 'Checkbox') {
    if (!text) return null
    if (validType(type, text)) return type === 'Number' ? Number(text) : asBoolean(text)
  }
  return text
}

function write(type, value, name) {
  if (value === null) return ''
  const expected = type === 'Number' ? 'number' : type === 'Checkbox' ? 'boolean' : 'string'
  if (typeof value === expected) {
    const text = type === 'Checkbox' ? (value ? 'TRUE' : 'FALSE') : String(value)
    if (!text || validType(type || 'Text', text)) return text
  }
  throw Error(name + ' · ' + (type || 'Text') + ' required')
}

function evaluate(vm, fn, item, expired) {
  const input = vm.newString(JSON.stringify(item))
  try {
    const pending = vm.unwrapResult(vm.callFunction(fn, vm.undefined, input))
    try {
      let count
      do {
        if (expired()) throw Error('Script timed out.')
        count = vm.unwrapResult(vm.runtime.executePendingJobs(128))
      } while (count === 128)
      const state = vm.getPromiseState(pending)
      if (state.type === 'pending') throw Error('Unresolved promise.')
      const output = vm.unwrapResult(state)
      try {
        return JSON.parse(vm.getString(output))
      } finally {
        output.dispose()
      }
    } finally {
      pending.dispose()
    }
  } finally {
    input.dispose()
  }
}

export async function runScript({ head, types, rows, ids, code }, limit = 20000) {
  const module = await newQuickJSWASMModuleFromVariant(variant)
  const vm = module.newContext()
  const deadline = Date.now() + limit
  const expired = () => Date.now() >= deadline
  vm.runtime.setMemoryLimit(32 * 1024 ** 2)
  vm.runtime.setMaxStackSize(512 * 1024)
  vm.runtime.setInterruptHandler(expired)
  const run = (source) => vm.unwrapResult(vm.evalCode(source, 'local.js', { type: 'global' }))
  let fn
  try {
    run(setup).dispose()
    run(code).dispose()
    run("if (typeof runOnItem !== 'function') throw Error('Define runOnItem(item).')").dispose()
    fn = run('processItem')
    const columns = new Map(head.map((key, j) => [key, j]))
    const patches = [],
      examples = []
    let size = 0
    for (const [i, row] of rows.entries()) {
      try {
        const item = Object.fromEntries(head.map((key, j) => [key, read(types?.[j], row[j])]))
        const fields = evaluate(vm, fn, item, expired)
        if (!Array.isArray(fields) || fields.length > head.length)
          throw Error('Invalid script result.')
        const changes = []
        for (const pair of fields) {
          if (!Array.isArray(pair) || pair.length !== 2) throw Error('Invalid script result.')
          const [key, value] = pair
          if (!columns.has(key)) throw Error('Unknown column · ' + String(key).slice(0, 100))
          const j = columns.get(key)
          const text = write(types?.[j], value, key)
          if (text !== row[j]) {
            size += text.length
            if (size > 32000000) throw Error('Output too large')
            changes.push([j, text])
          }
        }
        if (changes.length) patches.push([ids[i], changes])
        if (i < 5)
          examples.push([
            ids[i],
            changes.map(([j, text]) => [head[j], excerpt(row[j]), excerpt(text)]),
          ])
      } catch (e) {
        if (expired()) throw Error('Script timed out.')
        throw Error('Record ' + (ids[i] + 1) + '. ' + String(e?.message ?? e).slice(0, 500))
      }
    }
    const log = run('JSON.stringify(messages)')
    let logs
    try {
      logs = JSON.parse(vm.getString(log))
    } finally {
      log.dispose()
    }
    if (
      !Array.isArray(logs) ||
      logs.length > 50 ||
      logs.some((s) => typeof s !== 'string' || s.length > 500)
    )
      throw Error('Invalid script result.')
    return { patches, examples, logs, processed: rows.length, edited: patches.length }
  } finally {
    fn?.dispose()
    vm.dispose()
  }
}
