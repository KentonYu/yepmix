import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  categories,
  estimate,
  targetPrice,
  processingRate,
  regions,
  regulatory,
} from '../src/seller.ts'

const order = { price: 1000, cost: 0, qty: 1, shipping: 0, postage: 0, extra: 0 }
const base = {
  etsy: false,
  store: false,
  category: 'Most categories',
  fee: 8,
  fixed: 0,
  listing: 0,
  ads: 0,
  cap: 100,
  tax: 0,
  otherRate: 0,
  taxShipping: true,
  goal: 'Net profit',
  target: 50,
}
const etsy = { ...base, etsy: true, fee: 3, fixed: 0.25, listing: 0.2 }
function ebay(category, store, price = 1000, options = {}, values = {}) {
  return estimate({ ...order, price, ...values }, { ...base, category, store, ...options })
}

// Dollar amounts at a $1,000 sale, percentage component only. See the two
// US final value tables linked in docs/seller-pricing.md.
const expected = {
  'Most categories': [136, 127],
  'Books and movies': [153, 153],
  Music: [153, 153],
  'Vinyl records': [136, 127],
  'Comics & trading cards': [132.5, 123.5],
  NFTs: [50, 50],
  Stamps: [136, 97],
  Coins: [132.5, 90],
  Bullion: [136, 75],
  'Musical instruments': [136, 103.5],
  'DJ & pro audio': [136, 93.5],
  'Guitars and basses': [67, 67],
  'Athletic shoes': [80, 70],
  Handbags: [150, 130],
  Jewelry: [150, 130],
  Watches: [150, 125],
  'Heavy equipment': [30, 25],
  Electronics: [136, 93.5],
  'Tripods & supports': [136, 127],
  'Camera & phone accessories': [136, 127],
  Laptops: [136, 73.5],
  'Desktops & tablets': [136, 73.5],
  'Selected computer hardware': [136, 73.5],
  'Computer accessories': [136, 127],
  'Batteries & power': [136, 127],
  'Video game consoles': [136, 73.5],
  'Video games & accessories': [136, 127],
  'Motors parts & tools': [136, 115],
  'Motors tires': [136, 95],
  'Motors apparel & gear': [136, 127],
  'In-car technology & GPS': [136, 93.5],
  'Custom rate': [80, 80],
}
test('every US category has standard/Starter and Basic+ fee expectations', () => {
  assert.deepEqual([...categories].sort(), Object.keys(expected).sort())
  for (const [cat, [normal, store]] of Object.entries(expected)) {
    assert.equal(ebay(cat, false).transaction, normal, cat)
    assert.equal(ebay(cat, true).transaction, store, cat)
  }
})
test('industrial insertion is $20 once for every store level, not the optional $5 reserve', () => {
  for (const store of [false, true]) {
    const r = ebay('Heavy equipment', store, 16000, { listing: 5 }, { qty: 2 })
    assert.equal(r.listing, 20)
    assert.equal(r.transaction, store ? 760 : 910)
    assert.equal(r.fees, store ? 780.4 : 930.4)
    assert.equal(ebay('Guitars and basses', store, 500, { listing: 0.35 }).listing, 0)
  }
})
test('per-item cutoffs for Motors, coins, watches, media, collectibles, and flat NFT fees', () => {
  for (const [cat, store, price, value] of [
    ['Motors parts & tools', true, 2000, 138.5],
    ['Motors tires', true, 2000, 118.5],
    ['Motors apparel & gear', true, 2000, 150.5],
    ['In-car technology & GPS', true, 2000, 117],
    ['Motors tires', false, 8000, 1031.75],
    ['Coins', true, 5000, 383.5],
    ['Watches', true, 6000, 315],
    ['Watches', false, 8500, 602.5],
    ['Books and movies', true, 3500, 406],
    ['Comics & trading cards', false, 8500, 1017.25],
    ['Comics & trading cards', true, 3500, 332.25],
    ['NFTs', false, 10000, 500],
    ['NFTs', true, 10000, 500],
    ['Guitars and basses', true, 3500, 191],
    ['Laptops', true, 3500, 207.25],
    ['Electronics', true, 30, 2.81],
  ])
    assert.equal(ebay(cat, store, price).transaction, value, cat)
})
test('whole-sale thresholds change the entire rate and shoe order fee per qualifying pair', () => {
  for (const [cat, store, limit, at, above] of [
    ['Jewelry', true, 5000, 650, 350],
    ['Jewelry', false, 5000, 750, 450],
    ['Handbags', true, 2000, 260, 140],
    ['Handbags', false, 2000, 300, 180],
    ['Bullion', true, 1500, 112.5, 75],
    ['Bullion', true, 10000, 500, 450],
    ['Bullion', false, 7500, 1020, 525],
  ]) {
    assert.equal(ebay(cat, store, limit).transaction, at, cat)
    assert.equal(ebay(cat, store, limit + 0.01).transaction, above, cat)
  }
  assert.equal(ebay('Athletic shoes', true, 149.99).fees, 19.45)
  assert.equal(ebay('Athletic shoes', true, 150, {}, { qty: 2 }).fees, 21)
  assert.equal(ebay('Athletic shoes', false, 75, {}, { qty: 2 }).fees, 20.8)
})
test('shipping exceptions do not reduce revenue or change marketplace tax', () => {
  const special = ebay('Most categories', true, 100, { feeShipping: 0, tax: 10 }, { shipping: 20 })
  assert.deepEqual(
    [special.revenue, special.tax, special.transaction, special.profit],
    [120, 12, 14.22, 105.38],
  )
  assert.equal(ebay('Athletic shoes', false, 140, { feeShipping: 0 }, { shipping: 10 }).fees, 19.44)
  assert.equal(ebay('Athletic shoes', false, 140, {}, { shipping: 10 }).fees, 12)
})
test('US cross-border and seller performance adjustments are separate and mutually exclusive by status', () => {
  for (const [status, fee] of [
    ['No surcharge', 0],
    ['Below Standard', 60],
    ['Below Standard (4+ months)', 70],
    ['Very High INAD returns', 50],
    ['Very High INAD returns (4+ months)', 60],
  ]) {
    const r = ebay('Most categories', false, 1000, { performance: status, internationalFee: true })
    assert.deepEqual([r.international, r.performance, r.fees], [16.5, fee, 152.9 + fee])
  }
})
test('Etsy Payments bank currencies, domestic and international fees and local regulatory rates', () => {
  const rows = readFileSync(new URL('./etsy-rates.csv', import.meta.url), 'utf8')
    .trim()
    .split('\n')
    .slice(1)
  assert.equal(rows.length, 64)
  const banks = new Set()
  for (const row of rows) {
    const [bank, international, currency, rate, flat, reg] = row.split(',')
    banks.add(bank)
    const [cur, , fixed] = regions[bank]
    const fee = processingRate(bank, international === '1')
    assert.deepEqual([cur, fee, fixed, regulatory[bank] ?? 0], [currency, +rate, +flat, +reg], row)
    const r = estimate(order, { ...etsy, fee, fixed, otherRate: regulatory[bank] ?? 0 })
    assert.equal(r.processing, 10 * Number(rate) + Number(flat), row)
    assert.equal(r.other, Number((10 * Number(reg)).toFixed(2)), row)
  }
  assert.deepEqual([...banks].sort(), Object.keys(regions).sort())
  assert.equal(Object.keys(regulatory).length, 9)
})
test('Etsy gift wrap and shipping enter all fee bases, separately collected tax only enters processing', () => {
  const r = estimate(
    { ...order, price: 50, qty: 2, shipping: 5 },
    { ...etsy, giftWrap: 5, tax: 10, ads: 12, otherRate: 1.14, conversion: true },
  )
  assert.deepEqual(
    [r.revenue, r.tax, r.listing, r.transaction, r.processing, r.ads, r.other, r.conversion],
    [110, 11, 0.4, 7.15, 3.88, 13.2, 1.25, 2.75],
  )
  assert.equal(estimate(order, { ...etsy, ads: 12 }).ads, 100)
  assert.equal(estimate(order, { ...etsy, ads: 15, cap: 85 }).ads, 85)
  assert.throws(() => estimate(order, { ...etsy, ads: 15, cap: 0 }))
})
test('new fee inputs flow into target prices', () => {
  for (const s of [
    { ...etsy, giftWrap: 15, ads: 12 },
    {
      ...base,
      store: true,
      category: 'Motors tires',
      feeShipping: 0,
      internationalFee: true,
      performance: 'Below Standard',
    },
    { ...base, category: 'Heavy equipment' },
  ]) {
    const o = { ...order, shipping: 15, cost: 100 }
    const price = targetPrice(o, s)
    assert.ok(price > 0)
    assert.ok(estimate({ ...o, price }, s).profit >= s.target)
    assert.ok(estimate({ ...o, price: price - 0.01 }, s).profit < s.target)
  }
})

test('target pricing keeps the last qualifying cent when tax rounds down at $10', () => {
  for (const [tax, price, target] of [
    [4, 9.62, 7.96],
    [7, 9.35, 7.69],
    [8, 9.26, 7.6],
    [8.25, 9.24, 7.58],
  ]) {
    const s = { ...base, tax, target }
    const r = estimate({ ...order, price }, s)
    assert.equal(r.processing, 0.3)
    assert.equal(r.profit, target)
    assert.equal(estimate({ ...order, price: price + 0.01 }, s).processing, 0.4)
    assert.equal(targetPrice(order, s), price)
  }
})
