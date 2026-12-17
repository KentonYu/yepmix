import type { Sheet } from './mailMerge.ts'

export const ordersSample: Sheet = {
  sheet: 'Orders',
  head: [
    'Order',
    'Item',
    'SKU',
    'Quantity',
    'Recipient',
    'Address',
    'City',
    'State',
    'ZIP',
    'Country',
  ],
  rows: [
    [
      '1001',
      'Cotton tote · Sage',
      'TT-04',
      '2',
      'Casey Park',
      '18 Maple Lane',
      'Portland',
      'ME',
      '04101',
      'US',
    ],
    ['1001', 'Pocket notebook', 'NB-01', '1', '', '', '', '', '', ''],
    [
      '1002',
      'Cotton tote · Sage',
      'TT-04',
      '1',
      'Jordan Lee',
      '46 Lake Street',
      'Boston',
      'MA',
      '02108',
      'US',
    ],
    [
      '1003',
      'Linen towel',
      'LN-02',
      '4',
      'Alex Kim',
      '7 Forest Way',
      'Austin',
      'TX',
      '78701',
      'US',
    ],
  ],
}
export const fields = {
  order: 'Order number',
  item: 'Item',
  qty: 'Quantity',
  sku: 'SKU',
  variant: 'Variant',
  recipient: 'Recipient',
  company: 'Company',
  street: 'Address',
  extra: 'Address line 2',
  city: 'City',
  state: 'State',
  zip: 'Postal code',
  country: 'Country',
}
type Field = keyof typeof fields
export type Mapping = Record<Field, number>
const names: Record<Field, string> = {
  order:
    'order number|order|order id|order no|bestellnummer|commande|numéro de commande|pedido|número de pedido|注文番号|注文ID|订单号|订单编号|订单ID',
  item: 'lineitem name|item name|product name|item|product|title|artikel|produkt|article|produit|producto|artículo|商品名|商品|商品名称|产品名称',
  qty: 'lineitem quantity|quantity|qty|units|menge|anzahl|quantité|cantidad|数量|商品数量|件数',
  sku: 'lineitem sku|sku|item sku|product sku|artikelnummer|référence|商品番号|商品编码|货号',
  variant: 'lineitem variant|variant|option|variation|variante|バリエーション|规格|商品规格',
  recipient:
    'shipping name|ship to name|recipient|recipient name|customer name|ship to|empfänger|destinataire|destinatario|氏名|宛名|收件人|收货人|收货人姓名',
  company: 'shipping company|company|firma|société|empresa|会社名|公司|公司名称',
  street:
    'shipping address1|shipping street|address 1|street|address|straße|adresse|dirección|住所|住所1|地址|收货地址|详细地址',
  extra: 'shipping address2|address 2|address line 2|adresse 2|dirección 2|住所2|地址第二行',
  city: 'shipping city|city|town|ort|ville|ciudad|市区町村|城市|市',
  state:
    'shipping province|shipping province name|shipping state|state|province|region|bundesland|provincia|都道府県|省|省份',
  zip: 'shipping zip|zip|zip code|postal code|postcode|plz|code postal|código postal|郵便番号|邮编|邮政编码',
  country: 'shipping country|country|land|pays|país|国|国家|国家或地区',
}
function norm(s: string) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}
function finder(head: string[]) {
  const keys = head.map(norm)
  return (aliases: string) => {
    for (const a of aliases.split('|')) {
      const i = keys.indexOf(norm(a))
      if (i >= 0) return i
    }
    return -1
  }
}
export function columns(head: string[]): Mapping {
  const find = finder(head)
  const out = {} as Mapping
  for (const k of Object.keys(fields) as Field[]) out[k] = find(names[k])
  if (out.order < 0 && find('lineitem quantity') >= 0) out.order = find('name')
  if (out.recipient < 0 && out.order !== find('name')) out.recipient = find('name')
  return out
}
type Product = { item: string; sku: string; variant: string; qty: number }
type Order = { id: string; address: string[]; items: Product[]; units: number }
const ship = ['recipient', 'company', 'street', 'extra', 'city', 'state', 'zip', 'country'] as const
export function pack(sheet: Sheet, m: Mapping, filter = true) {
  const used = Object.values(m).filter((i) => i >= 0)
  if (m.order < 0 || m.qty < 0 || (m.item < 0 && m.sku < 0))
    throw Error('Select order number, quantity and an item or SKU.')
  if (new Set(used).size !== used.length) throw Error('Choose a different column for each field.')
  if (sheet.rows.length > 5000) throw Error('Use up to 5,000 rows and 500 orders.')
  const find = finder(sheet.head)
  const cancel = find('cancelled at|canceled at'),
    financial = find('financial status'),
    fulfillment = find('fulfillment status'),
    line = find('lineitem fulfillment status'),
    shipping = find('lineitem requires shipping'),
    status = find('order status')
  const groups = new Map<string, { rows: number[]; closed: boolean; partial: boolean }>()
  const cell = (row: string[], i: number) => (row[i] ?? '').trim().replace(/\s+/g, ' ')
  const closed = ['fulfilled', 'cancelled', 'canceled', 'refunded', 'voided', 'closed', 'shipped']
  const skipped: string[] = []
  for (const [r, row] of sheet.rows.entries()) {
    if (row.every((v) => !v.trim())) continue
    const id = cell(row, m.order)
    if (!id) throw Error('Record ' + (r + 2) + '. Order number is missing.')
    const group = groups.get(id) ?? { rows: [] as number[], closed: false, partial: false }
    group.rows.push(r)
    const states = [financial, fulfillment, status].map((i) => norm(cell(row, i)))
    if (cell(row, cancel) || states.some((s) => closed.includes(s))) group.closed = true
    if (states.some((s) => s.startsWith('partial'))) group.partial = true
    groups.set(id, group)
  }
  if (groups.size > 500) throw Error('Use up to 5,000 rows and 500 orders.')
  const orders: Order[] = [],
    picks = new Map<string, Product>()
  let units = 0,
    skippedLines = 0
  for (const [id, g] of groups) {
    if (filter && (g.closed || g.partial)) {
      skipped.push(id)
      continue
    }
    const addr: Record<string, string> = {}
    const order: Order = { id, address: [], items: [], units: 0 }
    for (const r of g.rows) {
      const row = sheet.rows[r],
        get = (k: Field) => cell(row, m[k])
      const error = (msg: string) => Error('Record ' + (r + 2) + '. ' + msg)
      for (const k of ship) {
        const value = get(k)
        if (!value) continue
        if (addr[k] && addr[k] !== value)
          throw error('Conflicting shipping details for the same order.')
        addr[k] = value
      }
      const lineState = norm(cell(row, line))
      if (
        filter &&
        (closed.includes(lineState) ||
          lineState.startsWith('partial') ||
          ['false', 'no', '0'].includes(norm(cell(row, shipping))))
      ) {
        skippedLines++
        continue
      }
      const item = get('item'),
        sku = get('sku'),
        variant = get('variant'),
        q = get('qty')
      if (!item && !sku) throw error('Item and SKU are both empty.')
      if (!/^\d+$/.test(q) || +q < 1 || +q > 999999)
        throw error('Use a whole quantity from 1 to 999999.')
      const product = { item, sku, variant, qty: +q }
      order.items.push(product)
      order.units += product.qty
      const key = JSON.stringify([sku, item, variant])
      const prior = picks.get(key)
      if (prior) prior.qty += product.qty
      else picks.set(key, { ...product })
    }
    if (!order.items.length) continue
    order.address = [
      addr.recipient,
      addr.company,
      addr.street,
      addr.extra,
      [addr.city, addr.state, addr.zip].filter(Boolean).join(' '),
      addr.country,
    ].filter(Boolean)
    units += order.units
    orders.push(order)
  }
  if (!orders.length) throw Error('No items to pack. Check the order status filter.')
  const list = Array.from(picks.values()).sort(
    (a, b) =>
      a.sku.localeCompare(b.sku) ||
      a.item.localeCompare(b.item) ||
      a.variant.localeCompare(b.variant),
  )
  return { orders, list, units, skipped, skippedLines }
}
export type Batch = ReturnType<typeof pack>
export function pickTable(b: Batch) {
  return {
    head: ['SKU', 'Item', 'Variant', 'Quantity'],
    rows: b.list.map((v) => [v.sku, v.item, v.variant, String(v.qty)]),
  }
}
