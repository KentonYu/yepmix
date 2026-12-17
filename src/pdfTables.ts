export type Fragment = { x: number; y: number; width: number; height: number; text: string }
export type Grid = {
  rows: string[][]
  source: number
  page: number
  ocr: boolean
  include: boolean
  skip: number[]
  uncertain?: number
}
export type Options = {
  header: boolean
  combine: boolean
  trace: boolean
  numbers: 'Text' | '1,234.56' | '1.234,56'
}
export const initial: Options = { header: true, combine: true, trace: true, numbers: 'Text' }
export const tooLarge = 'Use fewer tables or pages.'
type Line = { y: number; height: number; cells: Fragment[] }

function median(ns: number[]) {
  return ns.sort((a, b) => a - b)[Math.floor(ns.length / 2)]
}

// Work in text-space points (pixels for OCR). Tolerances scale with the glyphs.
export function linesOf(words: Fragment[], spacing: number) {
  const out: Line[] = []
  for (const word of words.filter((w) => w.text.trim()).sort((a, b) => a.y - b.y)) {
    const last = out.at(-1)
    if (last && Math.abs(word.y - last.y) <= Math.max(last.height, word.height) * 0.46) {
      last.cells.push(word)
    } else out.push({ y: word.y, height: word.height, cells: [word] })
  }
  for (const line of out) {
    const cells: Fragment[] = []
    for (const w of line.cells.sort((a, b) => a.x - b.x)) {
      const prev = cells.at(-1)
      const gap = prev ? w.x - prev.x - prev.width : Infinity
      const em = Math.max(line.height, w.height)
      if (prev && gap < spacing * em) {
        if (Math.abs(prev.x - w.x) < 0.1 * em && prev.text === w.text.trim()) continue
        prev.text += (gap > 0.13 * em ? ' ' : '') + w.text.trim()
        prev.width = Math.max(prev.width, w.x + w.width - prev.x)
      } else cells.push({ ...w, text: w.text.trim() })
    }
    line.cells = cells
  }
  return out
}

function rectangle(lines: Line[]) {
  const width = Math.max(...lines.map((l) => l.cells.length))
  if (width > 100 || width * lines.length > 200000) throw Error(tooLarge)
  // Infer column gutters from complete rows, including right-aligned amounts.
  const complete = lines.filter((l) => l.cells.length === width)
  const anchors = Array.from({ length: width }, (_, i) => {
    const col = complete.map((l) => l.cells[i])
    return {
      left: Math.min(...col.map((c) => c.x)),
      right: Math.max(...col.map((c) => c.x + c.width)),
    }
  })
  // Debit and credit can be mutually exclusive, so even the widest row
  // may be missing a column. Only infer extra columns from repeated bands.
  const bands: { left: number; right: number; hits: number }[] = []
  if (lines.length >= 4) {
    for (const cell of lines.flatMap((l) => l.cells).sort((a, b) => a.x - b.x)) {
      const prev = bands.at(-1)
      if (prev && cell.x <= prev.right + 0.2 * cell.height) {
        prev.right = Math.max(prev.right, cell.x + cell.width)
        prev.hits++
      } else bands.push({ left: cell.x, right: cell.x + cell.width, hits: 1 })
    }
  }
  const columns = bands.length > width && bands.every((b) => b.hits >= 2) ? bands : anchors
  if (columns.length > 100 || columns.length * lines.length > 200000) throw Error(tooLarge)
  const cuts = columns.slice(1).map((a, i) => (a.left + columns[i].right) / 2)
  return lines.map(({ cells }) => {
    if (cells.length === columns.length) return cells.map((c) => c.text)
    const row = Array<string>(columns.length).fill('')
    let col = 0
    for (const c of cells) {
      const center = c.x + c.width / 2
      while (col < cuts.length && center > cuts[col]) col++
      row[col] += (row[col] ? ' ' : '') + c.text
    }
    return row
  })
}
export function detect(words: Fragment[], spacing = 0.85) {
  const lines = linesOf(words, spacing)
  const output: string[][][] = []
  let group: Line[] = []
  function finish() {
    while (group.length && group.at(-1)!.cells.length === 1) group.pop()
    if (group.filter((l) => l.cells.length > 1).length >= 2) output.push(rectangle(group))
    group = []
  }
  for (const line of lines) {
    const last = group.at(-1)
    if (last) {
      const gap = line.y - last.y
      const normal =
        group.length > 1
          ? median(
              group
                .slice(-6)
                .slice(1)
                .map((l, i) => l.y - group.slice(-6)[i].y),
            )
          : 0
      const height = Math.max(last.height, line.height)
      if (
        gap > height * 4.4 ||
        (normal && gap > Math.max(height * 2.6, normal * 1.9)) ||
        (last.cells.length === 1 && line.cells.length === 1)
      )
        finish()
    }
    if (line.cells.length > 1 || group.length) group.push(line)
  }
  finish()
  return output
}
export function validateGrids(grids: Grid[]) {
  let cells = 0
  for (const g of grids) {
    cells += g.rows.length * g.rows[0].length
    if (cells > 200000 || grids.length > 300) throw Error(tooLarge)
    for (const row of g.rows) if (row.some((v) => v.length > 32767)) throw Error(tooLarge)
  }
}

export function value(text: string, format: Options['numbers']) {
  if (format === 'Text') return text
  const v = text.trim()
  const amount =
    format === '1,234.56'
      ? /^-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/
      : /^-?(?:0|[1-9]\d*|[1-9]\d{0,2}(?:\.\d{3})+)(?:,\d+)?$/
  if (!amount.test(v) || v.replace(/\D/g, '').length > 15) return text
  return Number(
    format === '1,234.56' ? v.replaceAll(',', '') : v.replaceAll('.', '').replace(',', '.'),
  )
}
export function sheets(grids: Grid[], files: string[], o: Options, numericFrom = 0) {
  validateGrids(grids)
  const groups = new Map<string, { name: string; head: string[]; rows: (number | string)[][] }>()
  for (const [i, g] of grids.entries()) {
    if (!g.include) continue
    const skip = new Set(g.skip)
    const rows = g.rows.filter((_, i) => !skip.has(i))
    if (!rows.length) continue
    const head = o.header ? rows.shift()! : rows[0].map((_, n) => 'Column ' + (n + 1))
    if (!rows.length) throw Error('Include a data row or turn off the header option.')
    const id =
      o.combine && o.header && head.every((h) => h.trim()) ? JSON.stringify(head) : String(i)
    let group = groups.get(id)
    if (!group) {
      group = {
        name: 'Table ' + (groups.size + 1),
        head: o.trace ? [...head, 'Source PDF', 'Source page'] : head,
        rows: [],
      }
      groups.set(id, group)
    }
    for (const row of rows) {
      const values = row.map((s, i) => (i < numericFrom ? s : value(s, o.numbers)))
      if (o.trace) values.push(files[g.source], g.page + 1)
      group.rows.push(values)
    }
  }
  if (!groups.size) throw Error('Select at least one table.')
  return Array.from(groups.values())
}
