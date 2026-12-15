import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from '../src/calculations.ts'
import { skus } from '../src/sku.ts'

function values(slug, fields, options) {
  return calculate(slug, fields, 'USD', options).map(([, value]) => value)
}
test('SKU combinations use normalized codes with optional colors and sizes', () => {
  assert.deepEqual(
    skus(' Tee ', 'Navy, Sage', 'S, M', '-').rows.map((r) => r[0]),
    ['TEE-NAVY-S', 'TEE-NAVY-M', 'TEE-SAGE-S', 'TEE-SAGE-M'],
  )
  assert.deepEqual(skus('a-01', '蓝 色', '', '_').rows, [['A01_蓝色', 'A01', '蓝色', '']])
  assert.equal(skus('００２', '', '', '-').rows[0][0], '002')
})
test('SKU rejects normalized collisions, empty options, overlong and excessive codes', () => {
  assert.throws(() => skus('b', 'red, R-ED', '', '-'), /same code/)
  assert.throws(() => skus('b', 'red,', '', '-'), /letter or number/)
  assert.throws(() => skus('b'.repeat(64), '', '1', '-'), /64/)
  const many = Array.from({ length: 500 }, (_, i) => String(i)).join(',')
  assert.equal(skus('A', many, 'S,L', '-').rows.length, 1000)
  assert.throws(() => skus('A', many, 'S,M,L', '-'), /1,000/)
})
test('order payout reconciles fees to the cent and reports negative profit', () => {
  const key = 'marketplace-fee-calculator'
  assert.deepEqual(values(key, ['50', '25', '10', '.30']), [
    'USD 19.70',
    'USD 5.30',
    'USD 44.70',
    '39.40%',
  ])
  assert.deepEqual(values(key, ['9.99', '5', '50', '0']), [
    'USD -0.01',
    'USD 5.00',
    'USD 4.99',
    '-0.10%',
  ])
  assert.equal(values(key, ['0', '5', '10', '0'])[3], 'Undefined')
})
test('ROAS handles zero contribution, rejects zero spend and invalid input', () => {
  const key = 'roas-calculator'
  assert.deepEqual(values(key, ['2,000', '500', '40']), [
    '4.00×',
    '2.50×',
    'USD 800.00',
    'USD 300.00',
  ])
  assert.equal(values(key, ['1', '1', '0'])[1], 'Unreachable')
  for (const bad of ['0', '-1', '1,2', '1.2.3', '1e5', '0.1234567'])
    assert.throws(() => values(key, ['1', bad, '40']))
  assert.throws(() => values(key, ['1', '1', '101']))
})
test('currency converter uses the quoted rate and rounds the destination fee', () => {
  const key = 'currency-converter'
  assert.deepEqual(values(key, ['100', '0.80', '1']), [
    'GBP 79.20',
    'GBP 80.00',
    'GBP 0.80',
    'USD 100.00',
  ])
  assert.deepEqual(values(key, ['9.99', '1', '50'], { to: 'EUR' }).slice(0, 3), [
    'EUR 4.99',
    'EUR 9.99',
    'EUR 5.00',
  ])
  assert.throws(() => values(key, ['1', '0', '0']))
  assert.throws(() => values(key, ['1', '1', '0'], { to: 'USD' }))
})
test('sales tax in both directions and discounts reconcile after rounding', () => {
  const key = 'sales-tax-calculator'
  assert.deepEqual(values(key, ['100', '8.25']), ['USD 108.25', 'USD 8.25', 'USD 100.00'])
  assert.deepEqual(values(key, ['108.25', '8.25'], { inclusive: true }), [
    'USD 100.00',
    'USD 8.25',
    'USD 108.25',
  ])
  assert.deepEqual(values(key, ['.05', '10']), ['USD 0.06', 'USD 0.01', 'USD 0.05'])
  assert.deepEqual(values('discount-calculator', ['9.99', '50']), [
    'USD 5.00',
    'USD 4.99',
    'USD 9.99',
  ])
})
test('break even rounds up to whole units and needs positive contribution', () => {
  const key = 'break-even-calculator'
  assert.deepEqual(values(key, ['1000', '25', '10']), [
    '67',
    'USD 1675.00',
    'USD 15.00',
    'USD 5.00',
  ])
  assert.equal(values(key, ['0', '10', '5'])[0], '0')
  assert.throws(() => values(key, ['1', '10', '10']))
})
test('shipping can change the better offer', () => {
  const key = 'unit-price-calculator',
    amounts = ['12', '6', '18', '10']
  assert.equal(values(key, amounts)[0], 'Pack B')
  assert.equal(values(key, amounts, { shipping: ['0', '6'] })[0], 'Pack A')
  assert.throws(() => values(key, amounts, { shipping: ['0', '-6'] }))
})
