// This store never holds a File, any cell values or the generated ZIP.
type Batch = { id: string; until: number; resultKey?: boolean }
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('yepmix-split', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('batches')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(Error('blocked'))
  })
}

// One transaction for lookup and creation, including when two tabs start at once.
function update<T>(db: IDBDatabase, key: string, next: (previous: T | undefined) => T) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('batches', 'readwrite')
    const store = tx.objectStore('batches')
    let value: T
    const req = store.get(key)
    req.onsuccess = () => {
      value = next(req.result)
      store.put(value, key)
    }
    tx.oncomplete = () => resolve(value)
    tx.onabort = () => reject(tx.error)
  })
}

export type LegacyInput = () => Promise<{ file: Blob; sep?: string; column?: number } | undefined>
async function fingerprint(file: Blob, sep: string, column: number, salt: string, kind: string) {
  const header = JSON.stringify([salt, kind, sep, column])
  // Legacy file keys are unchanged. Bound peak memory for image archives.
  const blocks: BlobPart[] = [header]
  if (file.size > 128 * 1024 ** 2) {
    for (let offset = 0; offset < file.size; offset += 4 * 1024 ** 2) {
      blocks.push(
        await crypto.subtle.digest(
          'SHA-256',
          await file.slice(offset, offset + 4 * 1024 ** 2).arrayBuffer(),
        ),
      )
    }
  } else blocks.push(file)
  const bytes = await new Blob(blocks).arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
}
export async function localBatch(
  file: Blob,
  sep: string,
  column: number,
  kind = 'csv-zip-v1',
  legacy?: LegacyInput,
) {
  const db = await open()
  try {
    const now = Date.now()
    const known = new Set<string>()
    const oldIds = new Map<string, string>()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('batches', 'readwrite')
      const cursor = tx.objectStore('batches').openCursor()
      cursor.onsuccess = () => {
        const row = cursor.result
        if (!row) return
        if (row.value.until <= now) row.delete()
        else if (legacy && row.value.id && typeof row.key === 'string') {
          known.add(row.key)
          if (
            !row.value.resultKey &&
            (row.value.until <= now + 86400000 || row.value.until > now + 6 * 86400000)
          )
            oldIds.set(row.key, row.value.id)
        }
        row.continue()
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const salt = await update<string>(db, 'salt', (old) => old || crypto.randomUUID())
    const key = await fingerprint(file, sep, column, salt, kind)
    // Migrate an existing export ID only if this browser actually used that
    // exact output or configuration. A matching ID still needs entitlement checks.
    let previous: string | undefined
    if (legacy && !known.has(key) && oldIds.size) {
      const prior = await legacy()
      if (prior)
        previous = oldIds.get(
          await fingerprint(prior.file, prior.sep ?? '', prior.column ?? 0, salt, kind),
        )
    }
    const batch = await update<Batch>(db, key, (old) => ({
      id: old?.id ?? previous ?? crypto.randomUUID(),
      resultKey: true,
      until: Math.max(old?.until ?? 0, now + 7 * 86400000),
    }))
    return {
      id: batch.id,
      async remember(until: number) {
        const connection = await open()
        try {
          await update<Batch>(connection, key, (old) =>
            old?.id === batch.id ? { ...old, until } : (old ?? { ...batch, until }),
          )
        } finally {
          connection.close()
        }
      },
    }
  } finally {
    db.close()
  }
}

import { currentUsage, decision, spend, type Usage } from './allowance'
const usageKey = 'shared-exports-v1'

// Hold the IndexedDB write lock only for the synchronous browser hand-off.
// Other tabs cannot observe the same last free slot. No writes on cancel/error.
export async function allowance(id?: string, deliver?: () => void) {
  const db = await open()
  try {
    return await new Promise<{ state: Usage; action: ReturnType<typeof decision> }>(
      (resolve, reject) => {
        const tx = db.transaction('batches', deliver ? 'readwrite' : 'readonly')
        const store = tx.objectStore('batches')
        const read = store.get(usageKey)
        let state: Usage, action: ReturnType<typeof decision>
        read.onsuccess = () => {
          try {
            const now = Date.now()
            state = currentUsage(read.result, now)
            action = decision(state, id ?? '')
            if (id && deliver && action !== 'checkout') {
              if (action === 'free') {
                state = spend(state, id, now)
                store.put(state, usageKey)
              }
              deliver()
            }
          } catch (error) {
            tx.abort()
            reject(error)
          }
        }
        tx.onabort = () => reject(tx.error ?? Error('Download failed'))
        tx.oncomplete = () => resolve({ state, action })
      },
    )
  } finally {
    db.close()
  }
}
