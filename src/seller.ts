// Amounts are in settlement currency except a listing price with explicit FX. Rates are percentages.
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
// Canada also treats orders from the US as domestic.
export const crossBorder = ['AU', 'CA', 'NZ']
export function processingRate(country: string, international: boolean) {
  return international && crossBorder.includes(country) ? 4 : regions[country][1]
}
export const categories = [
  'Most categories',
  'Books and movies',
  'Music',
  'Vinyl records',
  'Comics & trading cards',
  'NFTs',
  'Stamps',
  'Coins',
  'Bullion',
  'Musical instruments',
  'DJ & pro audio',
  'Guitars and basses',
  'Athletic shoes',
  'Handbags',
  'Jewelry',
  'Watches',
  'Heavy equipment',
  'Electronics',
  'Tripods & supports',
  'Camera & phone accessories',
  'Laptops',
  'Desktops & tablets',
  'Selected computer hardware',
  'Computer accessories',
  'Batteries & power',
  'Video game consoles',
  'Video games & accessories',
  'Motors parts & tools',
  'Motors tires',
  'Motors apparel & gear',
  'In-car technology & GPS',
  'Custom rate',
] as const
export type Category = (typeof categories)[number]
export type Goal = 'Net profit' | 'Profit margin' | 'Return on cost'
export function insertionFee(category: Category, entered: number) {
  if (category === 'Heavy equipment') return 20
  if (category === 'Guitars and basses') return 0
  return entered
}
export const performanceRates = {
  'No surcharge': 0,
  'Below Standard': 6,
  'Below Standard (4+ months)': 7,
  'Very High INAD returns': 5,
  'Very High INAD returns (4+ months)': 6,
}
export type Performance = keyof typeof performanceRates
export type Setup = {
  feeShipping?: number
  internationalFee?: boolean
  performance?: Performance
  giftWrap?: number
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
// Allow for binary floating point drift at a half cent, e.g. $30 × 9.35%.
export const money = (v: number) => Math.round((v + Math.abs(v) * Number.EPSILON * 2) * 100) / 100
function finalValue(amount: number, s: Setup) {
  const { category, store } = s
  const tier = (pct: number, limit = store ? 2500 : 7500, over = 2.35) =>
    (Math.min(limit, amount) * pct + Math.max(0, amount - limit) * over) / 100
  const standard = store ? 12.7 : 13.6
  switch (category) {
    case 'NFTs':
      return amount * 0.05
    case 'Comics & trading cards':
      return tier(store ? 12.35 : 13.25)
    case 'Stamps':
      return tier(store ? 9.7 : standard)
    case 'Musical instruments':
      return tier(store ? 10.35 : standard)
    case 'Music':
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
    case 'Motors parts & tools':
    case 'Motors tires':
    case 'Motors apparel & gear':
    case 'In-car technology & GPS': {
      if (!store) return tier(standard)
      const motors = {
        'Motors parts & tools': 11.5,
        'Motors tires': 9.5,
        'Motors apparel & gear': 12.7,
        'In-car technology & GPS': 9.35,
      }
      return tier(motors[category], 1000)
    }
    case 'DJ & pro audio':
    case 'Electronics':
      return tier(store ? 9.35 : standard)
    case 'Desktops & tablets':
    case 'Selected computer hardware':
    case 'Video game consoles':
    case 'Laptops':
      return tier(store ? 7.35 : standard)
    case 'Custom rate':
      return (amount * s.fee) / 100
    case 'Vinyl records':
    case 'Camera & phone accessories':
    case 'Computer accessories':
    case 'Batteries & power':
    case 'Video games & accessories':
    case 'Tripods & supports':
    case 'Most categories':
      return tier(standard)
  }
}
// Use the same rounded order total for the forward estimate and the
// inverse search. A threshold computed from unrounded tax can miss a cent.
function totals(o: Order, s: Setup, price: number) {
  const wrap = s.etsy ? (s.giftWrap ?? 0) : 0
  const items = money(price * o.qty * (1 - (s.discount ?? 0) / 100) * (s.fx ?? 1))
  const revenue = money(items + o.shipping + wrap)
  const tax = money(((s.taxShipping ? revenue : items + wrap) * s.tax) / 100)
  return { items, revenue, tax, gross: money(revenue + tax) }
}
export function estimate(o: Order, s: Setup) {
  const { qty, cost, price, shipping, postage, extra } = o
  const { discount = 0, vat = 0, roas = 0, fx = 1 } = s
  const wrap = s.etsy ? (s.giftWrap ?? 0) : 0
  const feeShipping = s.etsy ? shipping : (s.feeShipping ?? shipping)
  if (!(fx > 0 && fx <= 100000) || !(roas >= 0 && roas <= 100000) || discount >= 100)
    throw Error('Check amounts and percentages.')
  if (!Number.isInteger(qty) || qty < 1 || qty > 10000)
    throw Error('Use a whole quantity from 1 to 10,000.')
  if (
    [
      price,
      cost,
      shipping,
      postage,
      extra,
      wrap,
      feeShipping,
      s.target,
      s.fixed,
      s.listing,
      s.cap,
    ].some((v) => !Number.isFinite(v) || v < 0 || v > 10000000) ||
    [s.ads, s.tax, s.otherRate, s.fee, discount, vat].some(
      (v) => !Number.isFinite(v) || v < 0 || v > 100,
    ) ||
    (s.etsy && s.ads > 0 && !roas && !s.cap) ||
    (s.goal === 'Profit margin' && s.target >= 100)
  )
    throw Error('Check amounts and percentages.')
  const { items, revenue, tax, gross } = totals(o, s, price)
  const costs = money(cost * qty + postage + extra)
  const sale = s.etsy ? revenue : gross
  // Shipping exceptions change the final value fee base, not seller revenue.
  const feeBase = money(items + feeShipping + tax)
  const waived = s.category === 'Athletic shoes' && feeBase >= 150 * qty
  const listing = money(s.etsy ? s.listing * qty : insertionFee(s.category, s.listing))
  const transaction = money(s.etsy ? revenue * 0.065 : finalValue(feeBase / qty, s) * qty)
  const fixed = s.etsy ? s.fixed : waived ? 0 : gross <= 10 ? 0.3 : 0.4
  const processing = money(fixed + (s.etsy ? (gross * s.fee) / 100 : 0))
  const ads = money(
    s.etsy && roas > 0 ? revenue / roas : Math.min((sale * s.ads) / 100, s.etsy ? s.cap : Infinity),
  )
  const conversion = s.etsy && s.conversion ? money(revenue * 0.025) : 0
  const international = !s.etsy && s.internationalFee ? money(gross * 0.0165) : 0
  const performance =
    !s.etsy && s.performance ? money((gross * performanceRates[s.performance]) / 100) : 0
  const other = money((sale * s.otherRate) / 100)
  const vatAmount = money(
    ((listing + transaction + processing + ads + other + international + performance) * vat) / 100,
  )
  const fees = money(
    listing +
      transaction +
      processing +
      ads +
      other +
      international +
      performance +
      conversion +
      vatAmount,
  )
  const payout = money(revenue - fees)
  const profit = money(payout - costs)
  return {
    revenue,
    international,
    performance,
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
  const limits: number[] = []
  if (!s.etsy && o.shipping <= 10) {
    let last = 0
    let high = Math.ceil(1100 / (1 - (s.discount ?? 0) / 100))
    while (high - last > 1) {
      const mid = Math.floor((last + high) / 2)
      if (totals(o, s, mid / 100).gross <= 10) last = mid
      else high = mid
    }
    if (last) limits.push(last)
  }
  limits.push(1_000_000_000)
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
