import { check, table } from './data.js'
export async function readParquet(file) {
  const { parquetMetadata, parquetRead } = await import('hyparquet')
  const metadata = parquetMetadata(file)
  const fields = metadata.schema.slice(1),
    count = Number(metadata.num_rows)
  check(
    fields.length <= 100 &&
      fields.every((f) => f.type && f.repetition_type !== 'REPEATED') &&
      count > 0 &&
      count <= 100000 &&
      count * fields.length <= 2000000 &&
      metadata.row_groups.reduce((n, g) => n + Number(g.total_byte_size), 0) <= 80000000,
    'Check format',
  )
  const rows = await new Promise((resolve, reject) => {
    parquetRead({ file, metadata, onComplete: resolve }).catch(reject)
  })
  check(rows.length === count, 'Check rows')
  const value = (x) =>
    x == null
      ? ''
      : x instanceof Date
        ? x.toISOString()
        : x instanceof Uint8Array
          ? new TextDecoder('utf-8', { fatal: true }).decode(x)
          : typeof x === 'object'
            ? JSON.stringify(x)
            : String(x)
  return table([fields.map((f) => f.name), ...rows.map((row) => row.map(value))])
}
export async function writeParquet(t) {
  const { parquetWriteBuffer } = await import('hyparquet-writer')
  return new Uint8Array(
    parquetWriteBuffer({
      columnData: t.head.map((name, i) => ({
        name,
        type: 'STRING',
        data: t.rows.map((r) => r[i]),
      })),
    }),
  )
}
// Generate statements for an existing data table. Do not execute user input.
export function inserts(t, dialect) {
  const mysql = dialect === 'MySQL',
    mssql = dialect === 'SQL Server'
  const end = mysql ? String.fromCharCode(96) : mssql ? ']' : '"'
  const identifier = (s) => {
    check(!/[\0\r\n]/.test(s), 'Check columns')
    return (mssql ? '[' : end) + s.replaceAll(end, end + end) + end
  }
  const string = (s) => {
    check(!s.includes('\0'), 'Check format')
    if (mysql)
      return (
        "CONVERT(X'" +
        Array.from(new TextEncoder().encode(s), (v) => v.toString(16).padStart(2, '0')).join('') +
        "' USING utf8mb4)"
      )
    const pg = dialect === 'PostgreSQL'
    const escaped = pg ? s.replaceAll('\\', '\\\\') : s
    return (mssql ? 'N' : pg ? 'E' : '') + "'" + escaped.replaceAll("'", "''") + "'"
  }
  const into =
    'INSERT INTO ' + identifier('data') + ' (' + t.head.map(identifier).join(', ') + ') VALUES ('
  check(into.length * Math.max(t.rows.length, 1) <= 32000000, 'Output too large')
  return t.rows.map((row) => into + row.map(string).join(', ') + ');').join('\n')
}
