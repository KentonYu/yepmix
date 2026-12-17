import type { sheets } from './pdfTables.ts'

export function financeCsv(groups: ReturnType<typeof sheets>) {
  const headers = Array.from(new Set(groups.flatMap((g) => g.head)))
  const quote = (v: string | number) => {
    const safe =
      typeof v === 'string' && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(v) && !/^-\d+([.,]\d+)?$/.test(v)
        ? "'" + v
        : String(v)
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  const rows = [headers.map(quote).join(',')]
  for (const group of groups) {
    const order = headers.map((h) => group.head.indexOf(h))
    for (const row of group.rows) rows.push(order.map((i) => quote(row[i] ?? '')).join(','))
  }
  return '\uFEFF' + rows.join('\r\n')
}
