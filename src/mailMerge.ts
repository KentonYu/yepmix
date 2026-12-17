// PDF coordinates are in points. Sheet origins here use the top left.
const mm = 72 / 25.4
export type Stock = {
  name: string
  w: number
  h: number
  cols: number
  rows: number
  width: number
  height: number
  pitch: number
}
function stock(
  name: string,
  w: number,
  h: number,
  cols: number,
  rows: number,
  width: number,
  height: number,
  pitch = width,
): Stock {
  return { name, w, h, cols, rows, width, height, pitch }
}
export const papers = {
  '5160': stock('5160 / 8160 · Letter · 30', 612, 792, 3, 10, 189, 72, 198),
  '5163': stock('5163 / 8163 · Letter · 10', 612, 792, 2, 5, 288, 144, 297),
  L7160: stock('L7160 · A4 · 21', 210 * mm, 297 * mm, 3, 7, 63.5 * mm, 38.1 * mm, 66 * mm),
  L7163: stock('L7163 · A4 · 14', 210 * mm, 297 * mm, 2, 7, 99.06 * mm, 38.1 * mm, 101.6 * mm),
  OL875: stock('OL875 · Letter · 30', 612, 792, 3, 10, 2.5935 * 72, 72, 2.7335 * 72),
  OL125: stock('OL125 · Letter · 10', 612, 792, 2, 5, 288, 144, 4.14 * 72),
  roll21: stock('2 × 1 in · 50.8 × 25.4 mm', 144, 72, 1, 1, 144, 72),
  roll42: stock('4 × 2 in · 101.6 × 50.8 mm', 288, 144, 1, 1, 288, 144),
  roll46: stock('4 × 6 in · 101.6 × 152.4 mm', 288, 432, 1, 1, 288, 432),
}
export type Paper = keyof typeof papers
export type Sheet = { sheet: string; head: string[]; rows: string[][] }
export type Options = {
  paper: Paper
  start: number
  copies: number
  font: number
  bold: boolean
  center: boolean
  skipDuplicates: boolean
  offsetX: number
  offsetY: number
}
export const initial: Options = {
  paper: '5160',
  start: 1,
  copies: 1,
  font: 11,
  bold: true,
  center: false,
  skipDuplicates: false,
  offsetX: 0,
  offsetY: 0,
}
export const sample: Sheet = {
  sheet: 'CSV',
  head: ['Name', 'Company', 'Address', 'City', 'State', 'ZIP', 'Country'],
  rows: [
    ['Casey Park', 'Elm Studio', '18 Maple Lane', 'Portland', 'ME', '04101', 'USA'],
    ['Jordan Lee', '', '46 Lake Street', 'Boston', 'MA', '02108', 'USA'],
    ['Sam Rivera', 'Oak Paper Co.', '210 Pine Road', 'Seattle', 'WA', '98101', 'USA'],
    ['Alex Kim', '', '7 Forest Way', 'Austin', 'TX', '78701', 'USA'],
    ['Robin Chen', '', '34 Garden Street', 'Denver', 'CO', '80202', 'USA'],
    ['Morgan Bell', 'Rose Books', '29 West Avenue', 'Newark', 'NJ', '07102', 'USA'],
  ],
}
export function position(p: Stock, i: number, x = 0, y = 0) {
  const left = (p.w - p.width - (p.cols - 1) * p.pitch) / 2
  const top = (p.h - p.rows * p.height) / 2
  return {
    x: left + (i % p.cols) * p.pitch + x * mm,
    y: top + Math.floor(i / p.cols) * p.height + y * mm,
  }
}
export const token = (name: string) => '{{' + name + '}}'
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
const aliases = {
  name: 'name|full name|recipient|recipient name|customer|contact|customer name|nom complet|destinataire|nombre completo|empfänger|vollständiger name|氏名|宛名|お名前|收件人|姓名|收货人|收货人姓名',
  first: 'first name|first|vorname|prénom|nombre|名',
  last: 'last name|last|surname|nachname|nom|apellido|apellidos|姓',
  company:
    'company|company name|business|organization|firma|société|entreprise|empresa|会社名|公司|公司名称',
  street:
    'address 1|address line 1|street address|street|address|address line|straße|strasse|adresse|adresse 1|dirección|dirección 1|calle|住所1|住所|地址|收货地址|详细地址',
  unit: 'address 2|address line 2|apt|suite|apartment|unit|adresse 2|dirección 2|住所2|建物名|地址第二行',
  city: 'city|town|locality|ville|ort|stadt|ciudad|市区町村|城市',
  state: 'state|province|province code|region|county|bundesland|région|provincia|都道府県|省|省份',
  zip: 'zip|zip code|postal code|postcode|post code|postal|plz|postleitzahl|code postal|código postal|郵便番号|邮编|邮政编码',
  country: 'country|country code|land|pays|país|国|国家',
}
export type Order = 'City first' | 'Postal code first' | 'Japan'
const prefixes = ['shipping', 'shipto', 'delivery', 'recipient', '']
const addressFields = new Set(
  prefixes.flatMap((prefix) =>
    [aliases.street, aliases.zip].flatMap((names) =>
      names.split('|').map((name) => prefix + normalize(name)),
    ),
  ),
)
export function suggest(head: string[], order: Order) {
  const keys = head.map(normalize)
  const field = (key: keyof typeof aliases, choices = prefixes) => {
    for (const prefix of choices) {
      for (const alias of aliases[key].split('|')) {
        const index = keys.indexOf(prefix + normalize(alias))
        if (index >= 0) return token(head[index])
      }
    }
    return ''
  }
  // An order export may use Name for the order number. Prefer the complete shipping block.
  let name = ''
  for (const prefix of prefixes) {
    const first = field('first', [prefix]),
      last = field('last', [prefix])
    name =
      field('name', [prefix]) ||
      (order === 'Japan' ? [last, first] : [first, last]).filter(Boolean).join(' ')
    if (name) break
  }
  const street = field('street'),
    unit = field('unit'),
    company = field('company'),
    city = field('city'),
    state = field('state'),
    zip = field('zip'),
    country = field('country')
  const lines =
    order === 'Japan'
      ? [zip, state + city + street, unit, company, name, country]
      : [
          name,
          company,
          street,
          unit,
          (order === 'City first' ? [city, state, zip] : [zip, city, state])
            .filter(Boolean)
            .join(' '),
          country,
        ]
  return lines.filter(Boolean).join('\n')
}
export function merge(sheet: Sheet, template: string, opts: Options) {
  const p = papers[opts.paper]
  const capacity = p.cols * p.rows
  if (
    !Number.isInteger(opts.start) ||
    opts.start < 1 ||
    opts.start > capacity ||
    !Number.isInteger(opts.copies) ||
    opts.copies < 1 ||
    opts.copies > 50
  )
    throw Error('Check the starting position and copies.')
  if (template.length > 2500) throw Error('Shorten the label layout.')
  const parts = template.split(/(\{\{[^{}]+\}\})/g)
  const fields = parts.map((v, i) => (i % 2 ? sheet.head.indexOf(v.slice(2, -2)) : -1))
  if (fields.some((n, i) => (i % 2 ? n < 0 : /\{\{|\}\}/.test(parts[i]))))
    throw Error('Unknown column. Insert a field from this sheet.')
  if (!fields.some((n) => n >= 0)) throw Error('Insert at least one column.')
  const checkFields = sheet.head.flatMap((name, i) =>
    fields.includes(i) && addressFields.has(normalize(name)) ? [i] : [],
  )
  const incomplete: number[] = []
  const seen = new Set<string>()
  const labels: { lines: string[]; row: number }[] = []
  let blank = 0,
    duplicates = 0
  for (const [r, row] of sheet.rows.entries()) {
    if (!fields.some((n) => n >= 0 && row[n].trim())) {
      blank++
      continue
    }
    let text = ''
    for (const [i, part] of parts.entries()) {
      text += i % 2 ? row[fields[i]] : part
      if (text.length > 2000) throw Error('Shorten the label layout.')
    }
    const lines = text
      .split(/\r\n?|\n/)
      .map((l) => l.replace(/[\t ]+/g, ' ').trim())
      .filter(Boolean)
    const key = lines.join('\n')
    if (opts.skipDuplicates && seen.has(key)) {
      duplicates++
      continue
    }
    if (checkFields.some((i) => !row[i].trim())) incomplete.push(r + 2)
    seen.add(key)
    const label = { lines, row: r + 2 }
    for (let i = 0; i < opts.copies; i++) labels.push(label)
    if (labels.length > 1000) throw Error('Use up to 1,000 labels including copies.')
  }
  if (!labels.length) throw Error('No rows contain data for these fields.')
  const pages = Math.ceil((labels.length + opts.start - 1) / capacity)
  return { labels, pages, capacity, blank, duplicates, incomplete }
}
export type Batch = ReturnType<typeof merge>
export function at(batch: Batch, opts: Options, page: number, slot: number) {
  return batch.labels[page * batch.capacity + slot - opts.start + 1]
}
export type Measure = (value: string, bold: boolean) => number
export type Layout = { size: number; lines: { text: string; bold: boolean; width: number }[] }
export function layout(lines: string[], o: Options, measure: Measure): Layout | null {
  const p = papers[o.paper]
  // Reserve at least 1/8 inch at the sides and 1/12 inch top and bottom.
  const max = p.width - 18
  for (let size = o.font; size >= 7; size -= 0.5) {
    const laid: Layout['lines'] = []
    const canAdd = () => (laid.length + 1) * size * 1.16 <= p.height - 12
    let ok = true
    for (const [i, text] of lines.entries()) {
      const bold = !i && o.bold
      let line = ''
      const cjk = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}\p{Script=Hangul}]/u.test(
        text,
      )
      if (measure(text, bold) * size <= max && canAdd()) {
        laid.push({ text, bold, width: measure(text, bold) * size })
        continue
      }
      const words = cjk ? Array.from(text) : text.split(' ')
      for (const word of words) {
        const next = line ? line + (cjk ? '' : ' ') + word : word
        if (measure(next, bold) * size <= max) {
          line = next
          continue
        }
        if (line) laid.push({ text: line, bold, width: measure(line, bold) * size })
        line = word
        if (!canAdd() || measure(word, bold) * size > max) {
          ok = false
          break
        }
      }
      if (!ok || !canAdd()) {
        ok = false
        break
      }
      laid.push({ text: line, bold, width: measure(line, bold) * size })
    }
    if (ok) return { size, lines: laid }
  }
  return null
}
