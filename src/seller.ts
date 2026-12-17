// All amounts in a calculation use the shop currency. Rates are percentages.
// See docs/seller-pricing.md for the source tables and exclusions.
export const regulatory: Record<string, number> = {
  CA: 0.5,
  FR: 1.14,
  HU: 1.97,
  IT: 0.8,
  IN: 0.05,
  ES: 0.88,
  TR: 1.67,
  GB: 0.48,
  VN: 1.24,
}
export const regions: Record<string, [string, number, number]> = {
  US: ['USD', 3, 0.25],
  GB: ['GBP', 4, 0.2],
  CA: ['CAD', 3, 0.25],
  AU: ['AUD', 3, 0.25],
  NZ: ['NZD', 3, 0.3],
  ...Object.fromEntries(
    'AT BE BG CY CZ DE EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SI SK'
      .split(' ')
      .map((id) => [id, ['EUR', 4, 0.3]]),
  ),
  ...Object.fromEntries(
    'AR BR CL CN EG GE KZ PK PE RS KR AE'.split(' ').map((id) => [id, ['USD', 6.5, 0.3]]),
  ),
  JP: ['USD', 6, 0.3],
  TH: ['USD', 6, 0.3],
  UA: ['USD', 6, 0.3],
  HK: ['HKD', 4.4, 2],
  CH: ['CHF', 4, 0.5],
  SG: ['SGD', 4.4, 0.35],
  DK: ['DKK', 4, 2.5],
  SE: ['SEK', 4, 3],
  NO: ['NOK', 4, 2.5],
  MX: ['MXN', 4.5, 8],
  IL: ['ILS', 4.5, 2],
  IN: ['INR', 5, 25],
  MY: ['MYR', 4.5, 2],
  MA: ['MAD', 4.5, 5],
  PH: ['PHP', 4.5, 25],
  ZA: ['ZAR', 4.5, 8],
  TR: ['TRY', 6.5, 14],
  ID: ['IDR', 4.5, 7000],
  VN: ['VND', 4.5, 11500],
}
export const categories = [
  'Most categories',
  'Books and movies',
  'Coins',
  'Guitars and basses',
  'Athletic shoes',
  'Handbags',
  'Jewelry',
  'Watches',
  'Bullion',
  'Heavy equipment',
  'Electronics',
  'Tripods & supports',
  'Laptops',
  'Custom rate',
] as const
export type Category = (typeof categories)[number]
export type Goal = 'Net profit' | 'Profit margin' | 'Return on cost'
export type Setup = {
  discount?: number
  vat?: number
  roas?: number
  conversion?: boolean
  fx?: number
  etsy: boolean
  store: boolean
  category: Category
  fee: number
  fixed: number
  listing: number
  ads: number
  cap: number
  tax: number
  otherRate: number
  taxShipping: boolean
  goal: Goal
  target: number
}
export type Order = {
  price: number
  qty: number
  cost: number
  shipping: number
  postage: number
  extra: number
}
export const money = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
function finalValue(amount: number, s: Setup) {
  const { category, store } = s
  const tier = (pct: number, limit = store ? 2500 : 7500, over = 2.35) =>
    (Math.min(limit, amount) * pct + Math.max(0, amount - limit) * over) / 100
  const standard = store ? 12.7 : 13.6
  switch (category) {
    case 'Books and movies':
      return tier(15.3)
    case 'Coins':
      return store ? tier(9, 4000) : tier(13.25)
    case 'Guitars and basses':
      return tier(6.7)
    case 'Athletic shoes':
      return (amount * (amount >= 150 ? (store ? 7 : 8) : standard)) / 100
    case 'Handbags':
      return (amount * (amount > 2000 ? (store ? 7 : 9) : store ? 13 : 15)) / 100
    case 'Jewelry':
      return (amount * (amount > 5000 ? (store ? 7 : 9) : store ? 13 : 15)) / 100
    case 'Watches': {
      const limit = store ? 5000 : 7500
      return (
        tier(store ? 12.5 : 15, 1000, store ? 4 : 6.5) -
        (Math.max(amount - limit, 0) * (store ? 1 : 3.5)) / 100
      )
    }
    case 'Bullion':
      return (
        (amount *
          (store ? (amount > 10000 ? 4.5 : amount > 1500 ? 5 : 7.5) : amount > 7500 ? 7 : 13.6)) /
        100
      )
    case 'Heavy equipment':
      return tier(store ? 2.5 : 3, 15000, 0.5)
    case 'Electronics':
      return tier(store ? 9.35 : standard)
    case 'Laptops':
      return tier(store ? 7.35 : standard)
    case 'Custom rate':
      return (amount * s.fee) / 100
    case 'Tripods & supports':
    case 'Most categories':
      return tier(standard)
  }
}
export function estimate(o: Order, s: Setup) {
  const { qty, cost, price, shipping, postage, extra } = o
  const { discount = 0, vat = 0, roas = 0, fx = 1 } = s
  if (!(fx > 0 && fx <= 100000) || !(roas >= 0 && roas <= 100000) || discount >= 100)
    throw Error('Check amounts and percentages.')
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000)
    throw Error('Use a whole quantity from 1 to 10,000.')
  if (
    [price, cost, shipping, postage, extra, s.target, s.fixed, s.listing, s.cap].some(
      (v) => !Number.isFinite(v) || v < 0 || v > 10000000,
    ) ||
    [s.ads, s.tax, s.otherRate, s.fee, discount, vat].some(
      (v) => !Number.isFinite(v) || v < 0 || v > 100,
    ) ||
    (s.goal === 'Profit margin' && s.target >= 100)
  )
    throw Error('Check amounts and percentages.')
  const items = money(price * qty * (1 - discount / 100) * fx)
  const revenue = money(items + shipping)
  const costs = money(cost * qty + postage + extra)
  const tax = money(((s.taxShipping ? revenue : items) * s.tax) / 100)
  const gross = money(revenue + tax)
  const sale = s.etsy ? revenue : gross
  const waived = s.category === 'Athletic shoes' && gross >= 150 * qty
  const listing = money(s.listing * (s.etsy ? qty : 1))
  const transaction = money(s.etsy ? revenue * 0.065 : finalValue(gross / qty, s) * qty)
  const fixed = s.etsy ? s.fixed : waived ? 0 : gross <= 10 ? 0.3 : 0.4
  const processing = money(fixed + (s.etsy ? (gross * s.fee) / 100 : 0))
  const ads = money(
    s.etsy && roas > 0 ? revenue / roas : Math.min((sale * s.ads) / 100, s.etsy ? s.cap : Infinity),
  )
  const conversion = s.etsy && s.conversion ? money(revenue * 0.025) : 0
  const other = money((sale * s.otherRate) / 100)
  const vatAmount = money(((listing + transaction + processing + ads + other) * vat) / 100)
  const fees = money(listing + transaction + processing + ads + other + conversion + vatAmount)
  const payout = money(revenue - fees)
  const profit = money(payout - costs)
  return {
    revenue,
    conversion,
    vatAmount,
    costs,
    tax,
    listing,
    transaction,
    processing,
    ads,
    other,
    fees,
    payout,
    profit,
    margin: revenue ? (profit * 100) / revenue : null,
    roi: costs ? (profit * 100) / costs : null,
  }
}
// Search cent prices, accounting for the $10 order-fee step and jumps in
// category fees. Check the proposed price against the rounded fee lines.
export function targetPrice(o: Order, s: Setup) {
  const base = estimate(o, s)
  if (s.goal === 'Return on cost' && !base.costs) return null
  const meets = (cents: number) => {
    const r = estimate({ ...o, price: cents / 100 }, s)
    const value = s.goal === 'Net profit' ? r.profit : s.goal === 'Profit margin' ? r.margin : r.roi
    return value !== null && value + 1e-9 >= s.target
  }
  let low = 1
  const threshold = Math.floor(
    (((10 - (s.taxShipping ? 0 : o.shipping)) / (1 + s.tax / 100) -
      (s.taxShipping ? o.shipping : 0)) *
      100) /
      o.qty /
      (1 - (s.discount ?? 0) / 100),
  )
  const limits = !s.etsy && threshold > 0 ? [threshold, 1_000_000_000] : [1_000_000_000]
  for (const limit of limits) {
    let high = limit
    if (!meets(high)) {
      low = limit + 1
      continue
    }
    while (high > low) {
      const mid = Math.floor((low + high) / 2)
      if (meets(mid)) high = mid
      else low = mid + 1
    }
    for (let n = Math.max(1, low - 6); n <= low; n++) if (meets(n)) return n / 100
  }
  return null
}
