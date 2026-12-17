import type { Sheet } from './mailMerge'
import type { Table, Report } from './financeReports'
import { centsOf } from './reconcile.ts'

// Column prefixes encode the input contract. Money stays in integer cents until workbook output.
// $ nonnegative money, ~ signed money, # units, + positive units, % rate (0–100),
// @ calendar day, ? optional text, otherwise a required key.
type Value<K> = K extends `${'$' | '~' | '#' | '+' | '%' | '@'}${string}` ? number : string
type Tuple<S> = S extends `${infer First} ${infer Rest}`
  ? [Value<First>, ...Tuple<Rest>]
  : [Value<S>]
type Cell = string | number
export type Job = {
  fields: string[]
  sample: string[][]
  wholeSheet?: (head:string[], rows:string[][])=>Table[]
  run: (rows: string[][], comma: boolean) => Table[]
}
export type Options = { map: number[]; comma: boolean }

export function label(field: string) {
  return field.replace(/^[$~#+%@?]/, '').replaceAll('_', ' ')
}
export function fields(spec: string) {
  return spec.split(' ')
}
export function check(ok: unknown, error = 'Check the selected fields and values.'): asserts ok {
  if (!ok) throw Error(error)
}
export function round(n: number) {
  check(Number.isFinite(n) && Math.abs(n) < 1e15, 'Check the amount and decimal separator.')
  return Math.sign(n) * Math.round(Math.abs(n))
}
export function percent(a: number, b: number) {
  return b === 0 ? '' : round((a / b) * 10000) / 100
}
export function sum<T>(rows: T[], value: (row: T) => number) {
  return rows.reduce((n, r) => n + value(r), 0)
}
export function group<T, K>(rows: T[], key: (row: T) => K) {
  const groups = new Map<K, T[]>()
  for (const row of rows) {
    const k = key(row),
      list = groups.get(k)
    if (list) list.push(row)
    else groups.set(k, [row])
  }
  return [...groups]
}
export function distinct<T>(rows: T[], key: (r: T) => string) {
  const seen = new Set<string>()
  rows.forEach((r, i) => {
    const k = key(r)
    check(!seen.has(k), 'Record ' + (i + 1) + '. Use a unique ID without empty values.')
    seen.add(k)
  })
}
export const iso = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10)
function read(field: string, value: string, comma: boolean): Cell {
  const raw = value.trim()
  check(raw.length <= 2048 && (raw || field.startsWith('?')), 'Check for missing or long values.')
  switch (field[0]) {
    case '@': {
      const time = Date.parse(raw + 'T00:00:00Z')
      check(
        /^\d{4}-\d\d-\d\d$/.test(raw) && Number.isFinite(time) && iso(time / 86400000) === raw,
        'Use YYYY-MM-DD for dates.',
      )
      return time / 86400000
    }
    case '+':
    case '#':
      check(/^\d{1,8}$/.test(raw) && (field[0] === '#' || +raw > 0), 'Check whole unit counts.')
      return Number(raw)
    case '~':
    case '%':
    case '$': {
      const v = centsOf(raw, comma)
      check(
        v !== null && (field[0] === '~' || v >= 0) && (field[0] !== '%' || v <= 10000),
        'Check the amount and decimal separator.',
      )
      return field[0] === '%' ? v / 100 : v
    }
    default:
      return raw
  }
}

export function table(name: string, headers: string, rows: Cell[][]): Table {
  const cols = fields(headers)
  const money = cols.flatMap((f, i) => (f.startsWith('$') ? [i] : []))
  check(
    rows.length <= 50000 && cols.length <= 100 && rows.length * cols.length <= 500000,
    'Reduce the output to 50,000 rows, 100 columns and 500,000 cells.',
  )
  return {
    name,
    head: cols.map(label),
    money,
    rows: rows.map((row) => {
      check(row.length === cols.length)
      return row.map((v, i) => {
        if (typeof v === 'string') {
          check(v.length <= 32000)
          return v
        }
        check(Number.isFinite(v) && Math.abs(v) < 1e15)
        return money.includes(i) ? round(v) / 100 : v
      })
    }),
  }
}

export function define<S extends string>(
  spec: S,
  sample: Cell[][],
  process: (rows: Tuple<S>[]) => Table[],
): Job {
  const cols = fields(spec)
  return {
    fields: cols,
    sample: sample.map((r) => r.map(String)),
    run(rows, comma) {
      const data = rows.map((row, i) => {
        try {
          return cols.map((f, j) => read(f, row[j] ?? '', comma)) as Tuple<S>
        } catch (error) {
          throw Error('Record ' + (i + 1) + '. ' + (error as Error).message)
        }
      })
      return process(data)
    },
  }
}
export function mapping(job: Job, head: string[], tr: (s: string) => string): Options {
  const norm = (v: string) =>
    v
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s_.()%-]/g, '')
  return {
    comma: false,
    map: (job.wholeSheet?job.fields.slice(0,1):job.fields).map((f) => {
      const k = label(f)
      const names = [norm(k), norm(tr(k))]
      const hits = head.flatMap((h, i) => (names.includes(norm(h)) ? [i] : []))
      return hits.length === 1 ? hits[0] : -1
    }),
  }
}
export function run(job: Job, sheet: Pick<Sheet, 'head' | 'rows'>, o: Options): Report {
  const { map, comma } = o
  check(sheet.rows.length && sheet.rows.length <= 10000, 'Use 1 to 10,000 rows per sheet.')
  check(
    map.length === (job.wholeSheet?1:job.fields.length) &&
      map.every((i) => Number.isInteger(i) && i >= 0 && i < sheet.head.length),
    'Select a column for each required field.',
  )
  check(new Set(map).size === map.length, 'Choose different columns for each field.')
  if(job.wholeSheet){
    const key=map[0]
    const cols=[key,...sheet.head.map((_,i)=>i).filter(i=>i!==key).sort((a,b)=>sheet.head[a].localeCompare(sheet.head[b]))]
    check(cols.length>1)
    const ordered=sheet.rows.map((r,i)=>{
      check(r[key]?.trim(),'Record '+(i+1)+'. Check for missing or long values.')
      check(cols.every(j=>(r[j]??'').length<=32000),'Check for missing or long values.')
      return cols.map(j=>r[j]??'')
    })
    const headers=cols.map(i=>sheet.head[i])
    check(headers.every(h=>h.length<=256))
    return {tables:job.wholeSheet(headers,ordered),count:ordered.length}
  }
  const tables = job.run(
    sheet.rows.map((r) => map.map((i) => r[i] ?? '')),
    comma,
  )
  return { tables, count: sheet.rows.length }
}
