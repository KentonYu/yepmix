import { limits, type Entry } from './stamp.ts'

export const divisions = ['By reference', 'Every N pages', 'Rename only'] as const
export const references = [
  'Invoice number',
  'Order number',
  'Text after label',
  'First line',
  'Original name',
] as const
export type Options = {
  division: (typeof divisions)[number]
  reference: (typeof references)[number]
  interval: string
  label: string
  prefix: string
}
export const initial: Options = {
  division: 'By reference',
  reference: 'Invoice number',
  interval: '1',
  label: '',
  prefix: '',
}
export type Source = Entry & { text: string[][] }
export type Part = { source: number; from: number; to: number; name: string }
export type RecordPart = Part & { id: string; missing: boolean }
export const key = (file: number, page: number) => file + '-' + page

// Match labels at word boundaries and read an identifier, never a whole paragraph.
const invoice =
  /(?:^|[^\p{L}\p{N}])(?:invoice|rechnungs?|facture|factura|請求書?|インボイス|发票|發票)(?:[\s.-]*(?:number|numéro|número|nummer|n\.?o\.?|nr\.?|n[º°]|num\.?|id|番号|編號|号(?:码)?))?(?=$|[\s#:.0-9-])\s*[:#.-]?\s*/giu
const order =
  /(?:^|[^\p{L}\p{N}])(?:purchase order|order|bestellung|bestell|commande|pedido|注文|受注|订单|訂單|p\.?o\.?)(?:[\s.-]*(?:number|numéro|número|nummer|n\.?o\.?|nr\.?|n[º°]|num\.?|id|番号|編號|号))?(?=$|[\s#:.0-9-])\s*[:#.-]?\s*/giu
function identifier(value: string) {
  const token = value
    .match(/^[\p{L}\p{N}][\p{L}\p{N}._/-]{0,79}(?![\p{L}\p{N}._/-])/u)?.[0]
    ?.replace(/[./_-]+$/, '')
  return token && /\p{N}/u.test(token) ? token : ''
}
export function reference(lines: string[], opts: Options) {
  if (opts.reference === 'Original name') return ''
  if (opts.reference === 'First line') return lines[0]?.trim() || ''
  const custom = opts.reference === 'Text after label'
  const label = opts.label.normalize('NFKC').trim().toLowerCase()
  if (custom && !label) return ''
  const found = new Set<string>()
  for (const [i, raw] of lines.entries()) {
    const line = raw.normalize('NFKC').trim()
    const next = lines[i + 1]?.normalize('NFKC').trim() || ''
    if (custom) {
      const at = line.toLowerCase().indexOf(label)
      if (at < 0) continue
      const value =
        line
          .slice(at + label.length)
          .replace(/^[\s:#]+/, '')
          .trim() || next
      if (value) found.add(value)
    } else {
      for (const match of line.matchAll(opts.reference === 'Invoice number' ? invoice : order)) {
        const value = line.slice(match.index + match[0].length).trim() || next
        const hit = identifier(value)
        if (hit) found.add(hit)
      }
    }
    if (found.size > 1) return ''
  }
  return [...found][0] ?? ''
}
function safe(s: string) {
  const clean = s
    .normalize('NFKC')
    .replace(/[\\/:*?"<>|\x00-\x1F\x7f\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '')
  const base = Array.from(clean).slice(0, 55).join('').trim().replace(/\.+$/, '')
  return /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(base) ? '_' + base : base
}
export function makePlan(
  sources: Source[],
  opts: Options,
  cuts: Record<string, boolean> = {},
  edits: Record<string, string> = {},
) {
  limits(sources.map((s) => s.file))
  const interval = Number(opts.interval)
  if (
    opts.division === 'Every N pages' &&
    (!/^\d+$/.test(opts.interval) || interval < 1 || interval > 1000)
  )
    throw Error('Use 1 to 1,000 pages per file.')
  if (opts.reference === 'Text after label' && !opts.label.trim())
    throw Error('Enter a label to look for.')
  const used = new Set<string>(),
    parts: RecordPart[] = []
  const counters = new Map<string, number>()
  let count = 0
  for (const [source, s] of sources.entries()) {
    count += s.pages
    if (count > 1000) throw Error('Use up to 1,000 pages in total.')
    const base = safe(s.file.name.replace(/\.pdf$/i, '')) || 'PDF'
    const refs = s.text.map((lines) => reference(lines, opts))
    const starts = [0]
    for (let i = 1; i < s.pages; i++) {
      if (opts.division === 'Rename only') continue
      const split =
        opts.division === 'Every N pages' ? i % interval === 0 : !refs[i] || refs[i] !== refs[i - 1]
      if (cuts[key(source, i)] ?? split) starts.push(i)
    }
    for (const [n, from] of starts.entries()) {
      const to = (starts[n + 1] ?? s.pages) - 1,
        id = key(source, from)
      const ref = refs[from]
      const missing = opts.reference !== 'Original name' && !ref && !edits[id]?.trim()
      const fallback =
        starts.length === 1
          ? base
          : Array.from(base).slice(0, 38).join('') + '-p' + String(from + 1).padStart(3, '0')
      const manual = edits[id]?.trim().replace(/\.pdf$/i, '')
      const stem = safe(manual || opts.prefix + (ref || fallback)) || fallback
      const lower = stem.toLowerCase()
      let name = stem + '.pdf',
        serial = counters.get(lower) ?? 1
      while (used.has(name.toLowerCase())) name = stem + ' (' + ++serial + ').pdf'
      counters.set(lower, serial)
      used.add(name.toLowerCase())
      parts.push({ source, from, to, id, missing, name })
    }
  }
  return parts
}
