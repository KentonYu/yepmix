import { readCSV } from './data.js'
self.onmessage = async ({ data: { files, isoDates } }) => {
  try {
    const data = []
    for (const file of files) {
      const buffer = new Uint8Array(await file.arrayBuffer())
      const sheets = /\.xlsx$/i.test(file.name)
        ? (await import('./excel.js')).openWorkbook(buffer, { isoDates })
        : [
            {
              sheet: 'CSV',
              ...readCSV(new TextDecoder('utf-8', { fatal: true }).decode(buffer)),
            },
          ]
      if (!sheets.some((s) => !s.error))
        throw new Error(sheets[0]?.error || 'No usable worksheets.')
      data.push({ name: file.name, size: file.size, sheets })
    }
    postMessage({ data })
  } catch (e) {
    postMessage({ error: e.message || 'Could not read the selected files.' })
  }
}
