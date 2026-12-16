import { check } from './data.js'

export const contactFields = {
  name: 'Full name',
  first: 'First name',
  last: 'Last name',
  email: 'Email',
  phone: 'Phone',
  company: 'Organization',
  title: 'Job title',
  note: 'Notes',
}
const guesses = [
  /^(?:fullname|name|contactname|nomcomplet|nombrecompleto|氏名)$/i,
  /^(?:firstname|givenname|vorname|prenom|prénom|nombre|名)$/i,
  /^(?:lastname|surname|familyname|nachname|nom|apellido|姓)$/i,
  /^(?:email|emailaddress|mail|courriel|correo|メール|メールアドレス)$/i,
  /^(?:phone|phonenumber|mobile|tel|telephone|telefon|téléphone|teléfono|電話|電話番号)$/i,
  /^(?:org|company|companyname|organi[sz]ation|firma|entreprise|empresa|会社|会社名)$/i,
  /^(?:title|jobtitle|position|beruf|poste|cargo|役職)$/i,
  /^(?:notes?|comments?|notiz|notas|メモ)$/i,
]
export function guessContacts(head) {
  return {
    ...Object.fromEntries(
      Object.keys(contactFields).map((key, i) => [
        key,
        head.find((h) => guesses[i].test(h.replace(/[\s._-]/g, ''))) ?? '',
      ]),
    ),
    custom: [],
  }
}
export function mappingError(head, map) {
  if (!map || !(map.name || map.first || map.last)) return 'Choose a name column for your contacts.'
  const cols = Object.keys(contactFields)
    .map((k) => map[k])
    .filter(Boolean)
  const names = new Set()
  for (const { column, key } of map.custom) {
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,47}$/.test(key) || names.has(key.toUpperCase()))
      return 'Use a unique field name with letters, numbers or hyphens.'
    names.add(key.toUpperCase())
    cols.push(column)
  }
  if (cols.some((c) => !head.includes(c)) || new Set(cols).size !== cols.length)
    return 'Choose a different column for each field.'
}
function escapeText(s) {
  return s
    .replace(/[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/([\\;,])/g, '\\$1')
    .replace(/\r\n?|\n/g, '\\n')
}
// RFC 6350 folding counts UTF-8 octets, including the continuation space.
function fold(s) {
  let line = '',
    size = 0,
    out = ''
  for (const ch of s) {
    const n = ch.codePointAt(0),
      bytes = n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4
    if (size + bytes > 75) {
      out += line + '\r\n'
      line = ' '
      size = 1
    }
    size += bytes
    line += ch
  }
  return out + line + '\r\n'
}
export function contactCards(t, map) {
  const error = mappingError(t.head, map)
  if (error) throw Error(error)
  check(t.rows.length, 'Check rows')
  const index = (k) => t.head.indexOf(map[k])
  const props = [
    ['EMAIL', index('email')],
    ['TEL;VALUE=text', index('phone')],
    ['ORG', index('company')],
    ['TITLE', index('title')],
    ['NOTE', index('note')],
    ...map.custom.map(({ key, column }) => ['X-' + key.toUpperCase(), t.head.indexOf(column)]),
  ]
  const fn = index('name'),
    given = index('first'),
    family = index('last')
  const blocks = []
  let block = '',
    size = 0
  function flush() {
    const bytes = new TextEncoder().encode(block)
    size += bytes.length
    check(size <= 100 * 1024 * 1024, 'Output too large')
    blocks.push(bytes)
    block = ''
  }
  for (const [i, row] of t.rows.entries()) {
    const get = (j) => escapeText(row[j]?.trim() || '').trim()
    const first = get(given),
      last = get(family),
      name = get(fn) || [first, last].filter(Boolean).join(' ')
    if (!name) throw Error('Record ' + (i + 1) + '. A contact needs a name.')
    block += 'BEGIN:VCARD\r\nVERSION:4.0\r\nKIND:individual\r\n' + fold('FN:' + name)
    if (first || last) block += fold('N:' + last + ';' + first + ';;;')
    for (const [key, j] of props) {
      const value = get(j)
      if (value) block += fold(key + ':' + value)
    }
    block += 'END:VCARD\r\n'
    if (block.length >= 256 * 1024) flush()
  }
  if (block) flush()
  return new Blob(blocks, { type: 'text/vcard;charset=utf-8' })
}
