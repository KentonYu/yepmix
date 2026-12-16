export const maxBytes = 10 * 1024 * 1024
export const delimiters = [',', ';', '\t']
const messages = {
  FILE_LIMIT: 'Choose a smaller file. The limit is 10 MiB.',
  NOT_UTF8: 'Save your spreadsheet as CSV UTF-8 and try again.',
  NO_DATA: 'Include a header and at least one data row.',
  DELIMITER: 'Choose the delimiter that separates your columns.',
  BAD_HEADER: 'Give each column a unique, non-empty header.',
  ONE_COLUMN: 'We found only one column. Check the delimiter or include at least two columns.',
  BAD_QUOTE: 'Check quotation marks and the selected delimiter.',
  ROW_WIDTH: 'The number of fields does not match the header. Check the delimiter.',
  COLUMN_LIMIT: 'Reduce the file to 100 columns or fewer.',
  ROW_LIMIT: 'Reduce the file to 100,000 data rows or fewer.',
  CELL_LIMIT: 'Reduce the file to 2 million data cells or fewer.',
  GROUP_LIMIT: 'More than 200 groups. Try a category like Store instead of a unique ID.',
  CHECK_FAILED: 'The ZIP could not be verified. Try again with a smaller file.',
}
export class CsvError extends Error {
  code: keyof typeof messages
  constructor(code: keyof typeof messages, record?: number) {
    super((record ? 'Record ' + record + '. ' : '') + messages[code])
    this.name = 'CsvError'
    this.code = code
  }
}

// Only delimiters outside quoted fields end a cell. Keep original CR/LF inside quotes.
function scan(text: string, sep: string, sample = false, headerRecord = 0) {
  const rows: string[][] = []
  let blanks = 0,
    i = 0
  const newline = () => text[i] === '\r' || text[i] === '\n'
  function consumeBreak() {
    if (text[i++] === '\r' && text[i] === '\n') i++
  }
  while (i < text.length) {
    if (newline() && !headerRecord) {
      blanks++
      consumeBreak()
      continue
    }
    const row: string[] = []
    const n = rows.length + 1
    while (true) {
      const quoted = text[i] === '"'
      if (quoted) i++
      const start = i
      if (quoted) {
        while (true) {
          i = text.indexOf('"', i)
          if (i < 0) throw new CsvError('BAD_QUOTE', n)
          if (text[i + 1] !== '"') break
          i += 2
        }
        row.push(text.slice(start, i++).replaceAll('""', '"'))
        if (i < text.length && !newline() && text[i] !== sep) throw new CsvError('BAD_QUOTE', n)
      } else {
        while (i < text.length && !newline() && text[i] !== sep) {
          if (text[i] === '"') throw new CsvError('BAD_QUOTE', n)
          i++
        }
        row.push(text.slice(start, i))
      }
      if (row.length > 100) throw new CsvError('COLUMN_LIMIT')
      if (text[i] !== sep) break
      i++
    }
    if (headerRecord && !newline()) break
    if (newline()) consumeBreak()
    if (!sample) {
      if (n === 1) {
        if (row.length < 2) throw new CsvError('ONE_COLUMN')
        const names = row.map((v) => v.trim())
        if (names.includes('') || new Set(names).size !== names.length)
          throw new CsvError('BAD_HEADER')
      } else if (row.length !== rows[0].length) throw new CsvError('ROW_WIDTH', n)
      if (n > 100001) throw new CsvError('ROW_LIMIT')
      if ((n - 1) * row.length > 2000000) throw new CsvError('CELL_LIMIT')
    }
    rows.push(row)
    if (sample && rows.length === (headerRecord || 12)) break
  }
  return { rows, blanks }
}

// Look up the last repeated header without reading an entire large file.
// Large CSV counts blank records. Fall back to a numeric selector if the
// header is absent, wider than the menu, or outside this bounded preview.
export async function columnChoices(file: Blob, sep: string, skip: number, headers: number) {
  if (
    !Number.isSafeInteger(skip) ||
    skip < 0 ||
    !Number.isSafeInteger(headers) ||
    headers < 1 ||
    skip + headers > 1000 ||
    !/^[\t\x20-\x7e]$/.test(sep) ||
    sep === '"'
  )
    return []
  try {
    const text = await file.slice(0, 128 * 1024).text()
    const target = skip + headers
    const { rows } = scan(text, sep, true, target)
    if (rows.length !== target || rows[target - 1].length < 2) return []
    return rows[target - 1].map((name, i) => ({
      value: String(i + 1),
      label: i + 1 + ' · ' + (name.trim().slice(0, 100) || '—'),
    }))
  } catch {
    return []
  }
}

function detect(text: string) {
  const possible: number[] = delimiters.map((sep) => {
    try {
      const { rows } = scan(text, sep, true)
      if (!rows.length || rows[0].length < 2) return 0
      return rows.every((r) => r.length === rows[0].length) ? 3 : 2
    } catch {
      return 0
    }
  })
  const best = Math.max(...possible)
  if (best && possible.filter((n) => n === best).length > 1) throw new CsvError('DELIMITER')
  if (best) return delimiters[possible.indexOf(best)]
  // A malformed row can prevent sampling. Parse again for its precise error.
  const first = text.split(/[\r\n]/, 1)[0]
  return delimiters.find((s) => first.includes(s)) ?? ','
}

export function parse(bytes: Uint8Array, separator?: string) {
  if (bytes.length > maxBytes) throw new CsvError('FILE_LIMIT')
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new CsvError('NOT_UTF8')
  }
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) throw new CsvError('NOT_UTF8')
  const sep = separator || detect(text)
  const { rows, blanks } = scan(text, sep)
  if (rows.length < 2) throw new CsvError('NO_DATA')
  const formula = rows.some((row) => row.some((v) => /^[\t\r\n]|^\s*[=+@-]/.test(v)))
  const header = rows.shift()!
  return { header, rows, blanks, formula, sep }
}
export type Sheet = ReturnType<typeof parse>

function filename(key: string, index: number) {
  // Strip dots first so ../A keeps the safe path separator marker in _A.
  const clean = key
    .normalize('NFC')
    .replace(/^[\s._]+/, '')
    .replace(/[\x00-\x1f\x7f-\x9f/\\:*?"<>|]/g, '_')

  let label = '',
    bytes = 0
  const encoder = new TextEncoder()
  for (const char of clean) {
    bytes += encoder.encode(char).length
    if (bytes > 80) break
    label += char
  }
  return (
    String(index + 1).padStart(3, '0') + '-' + (label.replace(/[\s._]+$/g, '') || 'blank') + '.csv'
  )
}

export type Group = { key: string; file: string; indices: number[] }
export function group(sheet: Sheet, column: number) {
  const lookup = new Map<string, Group>()
  const normalized = new Set<string>()
  let similar = false,
    blank = false
  sheet.rows.forEach((row, i) => {
    const key = row[column]
    let entry = lookup.get(key)
    if (!entry) {
      if (lookup.size >= 200) throw new CsvError('GROUP_LIMIT')
      const folded = key.normalize('NFC').trim().toLowerCase()
      if (normalized.has(folded)) similar = true
      if (!folded) blank = true
      normalized.add(folded)
      entry = { key, file: filename(key, lookup.size), indices: [] }
      lookup.set(key, entry)
    }
    entry.indices.push(i)
  })
  return { groups: [...lookup.values()], similar, blank, column }
}
export type Split = ReturnType<typeof group>
