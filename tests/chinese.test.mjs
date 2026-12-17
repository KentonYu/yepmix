import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { billingMap } from '../src/documentRows.ts'
import { suggest as address } from '../src/mailMerge.ts'
import { columns } from '../src/packing.ts'
import { suggest as ledger } from '../src/reconcile.ts'
import { toolSlugs } from '../src/offers.ts'

test('Simplified Chinese covers each tool and shared interface string', () => {
  const read = (lang) =>
    JSON.parse(readFileSync(new URL('../src/locales/' + lang + '.json', import.meta.url)))
  const zh = read('zh')
  assert.deepEqual(new Set(Object.keys(zh.tools)), new Set(Object.values(toolSlugs)))
  for (const tool of Object.values(zh.tools)) {
    for (const field of tool.batch ? ['name','short'] : ['name', 'short', 'how', 'example'])
      assert.match(tool[field], /\p{Script=Han}/u)
  }
  for (const key of Object.keys(read('ja').messages)) assert.ok(zh.messages[key]?.trim(), key)
})

test('Chinese spreadsheet headers identify billing and shipping fields without rearranging data', () => {
  const fields = [
    '客户名称',
    '订单号',
    '单价',
    '商品名称',
    '数量',
    '开票日期',
    '税率',
    '到期日',
    '地址',
  ]
  assert.deepEqual(billingMap(fields), [1, 0, 8, 5, 7, 3, 4, 2, 6])
  const mapping = columns([...fields, '收货人', '邮政编码', '商品编码'])
  assert.deepEqual(
    [mapping.recipient, mapping.order, mapping.qty, mapping.zip, mapping.sku],
    [9, 1, 4, 10, 11],
  )
  assert.equal(
    address(['收货人', '详细地址', '邮政编码'], 'City first'),
    '{{收货人}}\n{{详细地址}}\n{{邮政编码}}',
  )
  const invoices = ledger(['币种', '发票号', '发票金额'], false)
  const receipts = ledger(['交易编号', '收款金额', '发票号', '币种'], true)
  assert.deepEqual(invoices, { currency: 0, ref: 1, amount: 2, transaction: -1, comma: false })
  assert.deepEqual(receipts, { transaction: 0, amount: 1, ref: 2, currency: 3, comma: false })
})
