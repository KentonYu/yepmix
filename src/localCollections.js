import { check } from './data.js'

const unavailable =
  'Browser storage unavailable. Download your work or free up space and try again.'
const stale = 'This collection changed in another tab or was deleted. Reopen it or save a copy.'
const conflict = 'Choose a different collection name in this folder.'
const dbName = 'yepmix-editor'
export function locationOf({ name, folder = '' }) {
  const parts = folder
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
  name = name.trim()
  check(
    name &&
      name.length <= 100 &&
      !name.includes('/') &&
      parts.length <= 10 &&
      parts.every((p) => p.length <= 100 && p !== '.' && p !== '..'),
    'Use a name without slashes and up to ten folder levels.',
  )
  return { name, folder: parts.join('/') }
}
export function snapshot(table, saved, copyRows = true, copyFilters = true) {
  const { head, rows, types, properties } = table
  return {
    table: {
      head,
      rows: copyRows ? rows : [],
      types,
      properties,
      ...(table.dates ? { dates: copyRows ? table.dates : [] } : {}),
    },
    saved: copyFilters ? saved : [],
  }
}
export function createEntry(location, content, existing) {
  const { table, saved } = content
  return {
    ...locationOf(location),
    id: existing?.id || crypto.randomUUID(),
    version: crypto.randomUUID(),
    updated: Date.now(),
    count: table.rows.length,
    columns: table.head.length,
    filters: saved.length,
  }
}
export function checkDirectory(list, expected, writes, deletes) {
  const items = new Map(list.map((e) => [e.id, e]))
  for (const e of expected)
    check(e.id && e.version && items.get(e.id)?.version === e.version, stale)
  for (const id of deletes) items.delete(id)
  for (const e of writes) items.set(e.id, e)
  const paths = [...items.values()].map((e) => JSON.stringify([e.folder, e.name]))
  check(paths.length === new Set(paths).size, conflict)
  return [...items.values()]
}
async function transaction(mode, begin) {
  let db
  try {
    db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(dbName, 1)
      req.onupgradeneeded = () => {
        req.result.createObjectStore('directory', { keyPath: 'id' })
        req.result.createObjectStore('records')
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject()
    })
  } catch {
    throw Error(unavailable)
  }
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['directory', 'records'], mode)
      let output, reason
      tx.oncomplete = () => resolve(output)
      tx.onabort = () => reject(reason || Error(unavailable))
      function receive(req, fn) {
        req.onsuccess = () => {
          try {
            output = fn(req.result)
          } catch (e) {
            reason = e instanceof DOMException ? Error(unavailable) : e
            tx.abort()
          }
        }
      }
      begin(tx.objectStore('directory'), tx.objectStore('records'), receive)
    })
  } catch (e) {
    if (e instanceof DOMException) throw Error(unavailable)
    throw e
  } finally {
    db.close()
  }
}

export const listCollections = () =>
  transaction('readonly', (dir, _, receive) => receive(dir.getAll(), (list) => list))
export const readCollection = (entry) =>
  transaction('readonly', (dir, records, receive) => {
    receive(dir.get(entry.id), (current) => {
      check(current?.version === entry.version, stale)
      receive(records.get(entry.id), (data) => {
        check(data, stale)
        return data
      })
    })
  })

// Check revisions and commit every directory entry and table together.
// No asynchronous work outside IndexedDB between the checks and writes.
export function commitCollections({ expected = [], writes = [], remove = [] }) {
  return transaction('readwrite', (dir, records, receive) => {
    receive(dir.getAll(), (list) => {
      const next = checkDirectory(
        list,
        [...expected, ...remove],
        writes.map((w) => w.entry),
        remove.map((e) => e.id),
      )
      for (const entry of remove) {
        dir.delete(entry.id)
        records.delete(entry.id)
      }
      for (const { entry, content } of writes) {
        dir.put(entry)
        if (content) records.put(content, entry.id)
      }
      return next
    })
  })
}
export async function saveCollection(table, saved, location, existing) {
  const content = snapshot(table, saved)
  const entry = createEntry(location, content, existing)
  await commitCollections({
    expected: existing?.id ? [existing] : [],
    writes: [{ entry, content }],
  })
  return entry
}
export async function cloneCollection(source, location, rows, filters) {
  const original = await readCollection(source)
  const content = snapshot(original.table, original.saved, rows, filters)
  const entry = createEntry(location, content)
  return commitCollections({ expected: [source], writes: [{ entry, content }] })
}
export async function organizeCollection(source, location) {
  const entry = {
    ...source,
    ...locationOf(location),
    version: crypto.randomUUID(),
    updated: Date.now(),
  }
  return commitCollections({ expected: [source], writes: [{ entry }] })
}
