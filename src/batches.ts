// This store never holds a File, any cell values or the generated ZIP.
type Batch = { id: string; until: number }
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

export async function localBatch(file: Blob, sep: string, column: number, kind = 'csv-zip-v1') {
  const db = await open()
  try {
    const now = Date.now()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('batches', 'readwrite')
      const cursor = tx.objectStore('batches').openCursor()
      cursor.onsuccess = () => {
        const row = cursor.result
        if (!row) return
        if (row.value.until <= now) row.delete()
        row.continue()
      }
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    const salt = await update<string>(db, 'salt', (old) => old || crypto.randomUUID())
    const header = JSON.stringify([salt, kind, sep, column])
    const bytes = await new Blob([header, file]).arrayBuffer()
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    const key = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
    const batch = await update<Batch>(
      db,
      key,
      (old) => old || { id: crypto.randomUUID(), until: now + 7 * 86400000 },
    )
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
