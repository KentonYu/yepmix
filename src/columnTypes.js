import { dateValue } from './dateValue.js'

export const columnTypes = [
  'Text',
  'Long text',
  'Email',
  'URL',
  'Phone',
  'Number',
  'Date only',
  'Date and time',
  'Checkbox',
]

export function asBoolean(s, aliases = true) {
  if (!aliases) return s === 'TRUE' ? true : s === 'FALSE' ? false : undefined
  if (/^(?:true|yes|1|checked)$/i.test(s.trim())) return true
  if (/^(?:false|no|0|unchecked)$/i.test(s.trim())) return false
}

export function linkFor(type, value) {
  if (type !== 'URL' && type !== 'Email' && type !== 'Phone') return
  const s = value.trim()
  if (!s || /[\u0000-\u001f\u007f]/.test(s)) return
  if (type === 'Email' && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(s))
    try {
      return 'mailto:' + encodeURIComponent(s).replace('%40', '@')
    } catch {
      return
    }
  if (type === 'Phone' && /^\+?[\d .()-]+$/.test(s) && /^\d{3,20}$/.test(s.replace(/\D/g, '')))
    return 'tel:' + s.replace(/[^+\d]/g, '')
  if (type === 'URL' && /^(https?|ftp):\/\/[^\s\\]+$/i.test(s)) {
    try {
      const url = new URL(s)
      if (!url.username && !url.password && url.hostname) return url.href
    } catch {}
  }
}
export function validType(type, s) {
  switch (type) {
    case 'Text':
    case 'Long text':
      return true
    case 'Number':
      return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)
    case 'Date only':
      return s.length === 10 && dateValue(s) !== undefined
    case 'Date and time':
      return s.length > 10 && dateValue(s) !== undefined
    case 'Checkbox':
      return asBoolean(s) !== undefined
    default:
      return !!linkFor(type, s)
  }
}
export const visible = (t, j) => !t.properties?.[j]?.hidden
export const draftColumns = (t) =>
  t.head.map((name, j) => ({
    source: name,
    name,
    type: t.types?.[j] ?? 'Text',
    description: '',
    width: 0,
    hidden: false,
    unique: false,
    enforce: false,
    ...t.properties?.[j],
  }))
