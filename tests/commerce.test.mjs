import test from 'node:test'
import assert from 'node:assert/strict'
import { categories, estimate, targetPrice, regions } from '../src/seller.ts'
import { skus, catalogRows } from '../src/sku.ts'
import { encode, pdf } from '../src/bars.js'
import { PDFDocument } from 'pdf-lib'

const order = { price: 100, qty: 1, cost: 25, shipping: 10, postage: 8, extra: 0 }
const setup = {
  etsy: true,
  store: false,
  category: 'Most categories',
  fee: 3,
  fixed: 0.25,
  listing: 0.2,
  ads: 0,
  cap: 100,
  tax: 0,
  otherRate: 0,
  taxShipping: true,
  goal: 'Net profit',
  target: 25,
}
const ebay = { ...setup, etsy: false, listing: 0 }
test('Etsy fees, shipping, sales tax and per-order processing', () => {
  const r = estimate(order, setup)
  assert.deepEqual([r.fees, r.payout, r.profit], [10.9, 99.1, 66.1])
  const t = estimate({ ...order, qty: 2 }, { ...setup, tax: 10 })
  assert.deepEqual([t.tax, t.listing, t.transaction, t.processing], [21, 0.4, 13.65, 7.18])
  assert.equal(estimate({ ...order, price: 1000 }, { ...setup, ads: 15 }).ads, 100)
  assert.equal(estimate(order, { ...setup, roas: 5 }).ads, 22)
  assert.ok(Object.keys(regions).length > 50)
  assert.throws(() => estimate({ ...order, qty: 1.5 }, setup))
  assert.throws(() => estimate(order, { ...setup, fx: 0 }))
})
test('eBay US applies the order threshold once and tiers per item', () => {
  const fee = (price, qty = 1, config = ebay) =>
    estimate({ ...order, price, qty, shipping: 0 }, config)
  assert.equal(fee(5, 2).processing, 0.3)
  assert.equal(fee(10.01).processing, 0.4)
  assert.equal(fee(8000).transaction, 1031.75)
  assert.equal(fee(4000, 2).transaction, 1088)
  assert.equal(fee(3000, 1, { ...ebay, store: true }).transaction, 329.25)
  const shoes = fee(150, 1, { ...ebay, category: 'Athletic shoes' })
  assert.equal(shoes.fees, 12)
})
test('US Basic Store tripods use standard fees, including the per-order charge', () => {
  const item = { price: 1000, qty: 1, cost: 0, shipping: 0, postage: 0, extra: 0 }
  const store = { ...ebay, store: true }
  const tripod = { ...store, category: 'Tripods & supports' }
  assert.ok(categories.includes(tripod.category))
  const result = estimate(item, tripod)
  assert.deepEqual(result, estimate(item, store))
  assert.deepEqual(
    [result.transaction, result.processing, result.fees, result.profit],
    [127, 0.4, 127.4, 872.6],
  )
  const electronics = estimate(item, { ...store, category: 'Electronics' })
  assert.equal(electronics.fees, 93.9)
  assert.equal(electronics.profit - result.profit, 33.5)
  assert.equal(targetPrice(item, { ...tripod, target: 872.6 }), 1000)
  assert.equal(estimate({ ...item, price: 3000 }, tripod).fees, 329.65)
  assert.equal(estimate(item, { ...tripod, store: false }).fees, 136.4)
})
test('target price meets goal after rounding, discounts, taxes and ads', () => {
  for (const options of [setup, ebay])
    for (const [goal, metric] of [
      ['Net profit', 'profit'],
      ['Profit margin', 'margin'],
      ['Return on cost', 'roi'],
    ]) {
      const s = { ...options, goal, ads: 10, tax: 9, discount: 15 }
      const price = targetPrice(order, s)
      assert.ok(price > 0)
      assert.ok(estimate({ ...order, price }, s)[metric] >= s.target)
    }
  assert.equal(targetPrice(order, { ...setup, goal: 'Profit margin', target: 99 }), null)
})
test('SKU lists map custom columns and reject truncated or repeated codes', () => {
  const t = skus('TEE', 'Navy', 'S', '-', {
    attributes: [{ name: 'Fabric', values: 'Wool,Silk' }],
    productLength: 2,
    optionLength: 2,
    productLast: true,
  })
  assert.deepEqual(
    t.rows.map((row) => row[0]),
    ['NA-S-WO-TE', 'NA-S-SI-TE'],
  )
  assert.equal(catalogRows([t, skus('CAP', 'Red', 'S', '-')]).rows[2][4], '')
  assert.throws(() => skus('TEE', 'Navy,Natural', 'S', '-', { optionLength: 2 }))
  assert.throws(() => catalogRows([t, t]))
})
test('all ten barcode variants encode, invalid check digits rejected', () => {
  for (const [format, value] of Object.entries({
    CODE128: 'SKU',
    EAN13: '4006381333931',
    UPC: '036000291452',
    CODE39: 'A10',
    codabar: 'A123B',
    UPCE: '04252614',
    ITF: '1234',
    ITF14: '10012345000017',
    POSTNET: '12345',
    EAN8: '96385074',
  })) {
    assert.match(encode(value, format), /^[012]+$/, format)
  }
  assert.equal(encode('12345', 'POSTNET').replaceAll('0', '').length, 32)
  assert.throws(() => encode('4006381333932', 'EAN13'))
  assert.throws(() => encode('123', 'ITF'))
})
test('one more than a label sheet adds a new page at the correct paper size', async () => {
  const label = { count: 1, value: '123', bits: encode('123', 'CODE128') }
  for (const [preset, count, width, height] of [
    ['5160', 30, 612, 792],
    ['L7160', 21, 595, 842],
    ['thermal', 1, 144, 72],
    ['large', 1, 288, 144],
  ]) {
    const doc = await PDFDocument.load(await pdf(Array(count + 1).fill(label), preset))
    assert.equal(doc.getPageCount(), 2)
    assert.equal(Math.round(doc.getPage(0).getWidth()), width)
    assert.equal(Math.round(doc.getPage(0).getHeight()), height)
  }
})
