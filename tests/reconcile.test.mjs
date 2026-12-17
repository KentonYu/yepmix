import test from 'node:test'
import assert from 'node:assert/strict'
import {
  exampleInvoices,
  examplePayments,
  reconcile,
  suggest,
  centsOf,
  statuses,
} from '../src/reconcile.ts'

function ledger(sheet, receipts = false) {
  return { sheet, columns: suggest(sheet.head, receipts) }
}
const invoices = ledger(exampleInvoices)
const payments = ledger(examplePayments, true)
function pair(a, b) {
  return reconcile(
    ledger({ head: ['Invoice', 'Total'], rows: a }),
    ledger({ head: ['Ref', 'Amount'], rows: b }, true),
  )
}
test('two payments, refund, unpaid invoice, excess and orphan all reconcile', () => {
  const { entries, payments: rows } = reconcile(invoices, payments)
  assert.deepEqual(
    entries.map((e) => e.status),
    statuses,
  )
  assert.deepEqual(
    entries.map((e) => e.balance),
    [0, 6000, 9000, -500, null],
  )
  assert.deepEqual(
    entries.map((e) => e.received),
    [12000, 24000, 0, 5000, 3200],
  )
  assert.equal(rows.length, 6)
  assert.equal(rows[3].amount, -1000)
  assert.equal(rows[3].status, 'Partially paid')
  assert.equal(rows[5].status, 'Unmatched payment')
})
test('exact reference including zeros and case, only outer whitespace is ignored', () => {
  const { entries } = pair(
    [
      [' 001 ', '0.3'],
      ['A', '90'],
    ],
    [
      ['001', '0.20'],
      ['001', '0.1'],
      ['1', '1'],
      ['a', '90'],
    ],
  )
  assert.deepEqual(
    entries.map((e) => e.status),
    ['Paid in full', 'Unpaid', 'Unmatched payment', 'Unmatched payment'],
  )
  assert.equal(entries[0].balance, 0)
})
test('different currencies cannot net together, even for the same invoice number', () => {
  const a = ledger({
    ...exampleInvoices,
    rows: [
      ['01', '10', 'usd'],
      ['01', '10', 'EUR'],
    ],
  })
  const b = ledger({ ...examplePayments, rows: [['01', '10,00', 'USD', 'x']] }, true)
  b.columns.comma = true
  assert.deepEqual(
    reconcile(a, b).entries.map((e) => e.balance),
    [0, 1000],
  )
  b.columns.currency = -1
  assert.throws(() => reconcile(a, b), /both sides/)
})
test('ambiguous records and invalid mappings stop before export', () => {
  assert.throws(
    () =>
      pair(
        [
          ['A', '1'],
          [' A', '1'],
        ],
        [['A', '1']],
      ),
    /Invoices\|2\|Duplicate/,
  )
  assert.throws(() => pair([['A', '1']], [['', '1']]), /Payments\|1\|Use an invoice/)
  assert.throws(() => pair([['A', '1']], [['A', '']]), /Payments\|1\|Check/)
  assert.throws(() => pair([['A', '-3']], [['A', '1']]), /Invoices\|1\|Check/)
  assert.throws(
    () =>
      reconcile(
        invoices,
        ledger(
          {
            ...examplePayments,
            rows: [
              ['A', '1', 'USD', 'x'],
              ['B', '2', 'USD', 'x'],
            ],
          },
          true,
        ),
      ),
    /Payments\|2\|Use unique/,
  )
  assert.throws(
    () => reconcile({ ...invoices, columns: { ...invoices.columns, amount: 0 } }, payments),
    /different columns/,
  )
})
test('strict signed cents reject grouping, overflow, scientific notation and precision loss', () => {
  assert.equal(centsOf('-1,02', true), -102)
  assert.equal(centsOf('+1.2', false), 120)
  for (const input of ['1,001', '1.001', '$1.00', '1 000', '1e3', '', 'NaN', '100000000', '12-']) {
    assert.equal(centsOf(input, true), null)
    assert.equal(centsOf(input, false), null)
  }
})
test('10,000 transactions stay exact and larger imports fail before partial output', () => {
  const rows = Array(10000).fill(['A', '99999999.99'])
  assert.equal(pair([['A', '1']], rows).entries[0].balance, 100 - 9999999999 * 10000)
  assert.throws(() => pair([['A', '1']], [...rows, rows[0]]), /10,000/)
})
