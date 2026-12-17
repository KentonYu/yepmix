export type Entry = { file: File; pages: number }
export const positions = [
  'Bottom right',
  'Bottom center',
  'Bottom left',
  'Top right',
  'Top center',
  'Top left',
] as const
export const modes = ['Bates numbering', 'Page numbers', 'No numbering'] as const
export type Settings = {
  mode: (typeof modes)[number]
  position: (typeof positions)[number]
  prefix: string
  start: string
  digits: number
  restart: boolean
  mark: string
  angle: number
  opacity: number
  size: number
  color: string
}
export const defaults: Settings = {
  mode: 'Bates numbering',
  position: 'Bottom right',
  prefix: 'DOC-',
  start: '1',
  digits: 6,
  restart: false,
  mark: '',
  angle: 35,
  opacity: 22,
  size: 66,
  color: '#a22c39',
}
export function limits(files: File[]) {
  if (
    !files.length ||
    files.length > 50 ||
    files.reduce((n, f) => n + f.size, 0) > 100 * 1024 * 1024
  )
    throw Error('Choose up to 50 PDFs and 100 MB in total.')
}
export function numberAt(o: Settings, offset: number, page: number, total: number) {
  if (o.mode === 'No numbering') return ''
  if (o.mode === 'Page numbers') return page + 1 + ' / ' + total
  const n = Number(o.start) + (o.restart ? 0 : offset) + page
  return o.prefix + String(n).padStart(o.digits, '0')
}
export function plan(entries: Entry[], opts: Settings) {
  limits(entries.map((e) => e.file))
  if (opts.mode === 'No numbering' && !opts.mark.trim())
    throw Error('Enter a watermark or choose numbering.')
  if (opts.mode === 'Bates numbering') {
    if (!/^\d{1,9}$/.test(opts.start)) throw Error('Enter a starting number with up to 9 digits.')
    if (!/^[\x20-\x7e]{0,24}$/.test(opts.prefix))
      throw Error('Use up to 24 English letters, numbers or keyboard symbols.')
  }
  let offset = 0
  return entries.map(({ file, pages }, i) => {
    const base = file.name
      .replace(/\.pdf$/i, '')
      .replace(/[\\/:*?"<>|\x00-\x1F\u202a-\u202e\u2066-\u2069]/g, '_')
    const name =
      String(i + 1).padStart(3, '0') + '-' + Array.from(base).slice(0, 48).join('') + '-marked.pdf'
    const first = numberAt(opts, offset, 0, pages),
      last = numberAt(opts, offset, pages - 1, pages)
    const row = { file, name, pages, offset, first, last }
    offset += pages
    if (offset > 1000) throw Error('Use up to 1,000 pages in total.')
    return row
  })
}
export type Job = ReturnType<typeof plan>[number]
export type JobMessage =
  | import('./splitExport.ts').SplitJob
  | { action: 'split-sample' }
  | { action: 'inspect'; files: File[] }
  | { action: 'sample' }
  | { action: 'stamp'; jobs: Job[]; opts: Settings; image?: Uint8Array; page?: number }
export type Result = { entries: Entry[] } | { bytes: Uint8Array<ArrayBuffer>; name: string }
