import { zipSync, unzipSync } from 'fflate'
import { CsvError, type Sheet, type Split } from './csv.ts'

export function line(row: string[]) {
  return (
    row.map((v) => (/[,"\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v)).join(',') +
    '\r\n'
  )
}

export function archive(sheet: Sheet, split: Split, progress = (_percent: number) => {}) {
  const seen = new Uint8Array(sheet.rows.length)
  const files: Record<string, Uint8Array> = {}
  const header = '\uFEFF' + line(sheet.header)
  const encoder = new TextEncoder()
  const headerBytes = encoder.encode(header).length
  let size = 0
  const { groups, column } = split
  groups.forEach(({ indices, key, file }, n) => {
    // Avoid excessive memory from a very large header repeated in every file.
    if (size + headerBytes > 32 * 1024 ** 2) throw new CsvError('CHECK_FAILED')
    const lines = indices.map((i) => {
      if (seen[i] || sheet.rows[i]?.[column] !== key) throw new CsvError('CHECK_FAILED')
      seen[i] = 1
      return line(sheet.rows[i])
    })
    files[file] = encoder.encode(header + lines.join(''))
    size += files[file].length
    progress(Math.round((55 * (n + 1)) / groups.length))
  })
  if (seen.includes(0)) throw new CsvError('CHECK_FAILED')
  const zip = zipSync(files, { level: 6 })
  progress(85)
  const check = unzipSync(zip)
  if (Object.keys(check).length !== groups.length) throw new CsvError('CHECK_FAILED')
  for (const { file } of groups) {
    const bytes = files[file]
    if (check[file]?.length !== bytes.length || bytes.some((b, i) => b !== check[file][i])) {
      throw new CsvError('CHECK_FAILED')
    }
  }
  progress(100)
  return zip
}
