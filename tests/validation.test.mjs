import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { applyStep, processTables } from '../src/studio.js'
import { compileRule, validateRows, validationCSV } from '../src/validation.js'

const basic = {
  op: 'Data validation',
  col: 'Value',
  kind: 'Whole number',
  comparison: 'Any valid value',
  failure: 'Report only',
}
const table = (values) => ({
  head: ['ID', 'Value'],
  rows: values.map((v, i) => [String(i + 1), v]),
})
const parse = async (t, i) =>
  Papa.parse(await validationCSV(t.validations, i).text(), { header: true }).data

test('integer and exact decimal comparisons include bounds, signed values and zeros', () => {
  const cases = [
    ['Between', [false, true, true, true, false]],
    ['Not between', [true, false, false, false, true]],
    ['Equals', [false, true, false, false, false]],
    ['Not equal', [true, false, true, true, true]],
    ['Less than', [true, false, false, false, false]],
    ['Greater than', [false, false, true, true, true]],
    ['At least', [false, true, true, true, true]],
    ['At most', [true, true, false, false, false]],
  ]
  for (const [comparison, truth] of cases) {
    const matches = compileRule({ ...basic, comparison, value: '-2', other: '+01' })
    assert.deepEqual(['-3', '-2', '0', '01', '+2'].map(matches), truth, comparison)
    for (const bad of ['', '  ', '0x00', '4.5', '12.0', '-', '1e3', 'Infinity'])
      assert.equal(matches(bad), false)
  }
  const decimal = compileRule({
    ...basic,
    kind: 'Decimal number',
    comparison: 'Greater than',
    value: '9007199254740993.01',
  })
  assert.ok(decimal('9007199254740993.01001'))
  assert.ok(!decimal('9007199254740993.01000'))
  const valid = compileRule({ ...basic, kind: 'Decimal number' })
  assert.deepEqual(['.5', '-0.4', ' +2 ', '+3.', '2,3', '2.3.4'].map(valid), [
    true,
    true,
    true,
    true,
    false,
    false,
  ])
})
test('dates, times and local date-times are strict and independent of the machine time zone', () => {
  const date = compileRule({
    ...basic,
    kind: 'Date only',
    comparison: 'Between',
    value: '2024-02-29',
    other: '2024-03-01',
  })
  assert.deepEqual(
    ['2024-02-29', '2024-02-30', '2024-03-01', '2024-03-02', '2023-02-29'].map(date),
    [true, false, true, false, false],
  )
  const time = compileRule({ ...basic, kind: 'Time only', comparison: 'At most', value: '23:58' })
  assert.deepEqual(
    ['00:00', '23:58:00', '23:58:01', '24:00', '10:60', '9:00', '12:01:60'].map(time),
    [true, true, false, false, false, false, false],
  )
  const dt = compileRule({
    ...basic,
    kind: 'Date and time',
    comparison: 'Equals',
    value: '2026-01-02 10:00',
  })
  assert.deepEqual(
    [
      '2026-01-02T10:00:00',
      '2026-01-02 10:00',
      '2026-01-02T10:00Z',
      '2026-01-02t10:00',
      '2026-01-02 10:01',
      '2026-01-02',
    ].map(dt),
    [true, true, false, false, false, false],
  )
})
test('Unicode length, exact lists, whitespace and skipped blanks', () => {
  const len = compileRule({ ...basic, kind: 'Text length', comparison: 'Equals', value: '2' })
  assert.deepEqual(['a😄', '中文', 'ā', '  ', ''].map(len), [true, true, false, true, false])
  const rule = { ...basic, kind: 'List of values', value: 'Red\r\nBlue\n  Space\n1\nRed\n' }
  const t = table(['Red', 'red', 'Blue', '  Space', ' Space', '1', '01', '', '   '])
  const report = validateRows(t, rule, true)
  assert.equal(report.failed, 5)
  assert.equal(report.checked, 9)
  const skip = validateRows(t, { ...rule, allowBlank: true }, true)
  assert.equal(skip.failed, 3)
  assert.equal(skip.checked, 7)
  assert.equal(skip.skipped, 2)
})
test('preview is non-mutating and clear, replace, ignore and remove preserve original failures', async () => {
  const source = table(['1', 'x', '2', 'z'])
  for (const [failure, expected] of [
    ['Report only', ['1', 'x', '2', 'z']],
    ['Clear value', ['1', '', '2', '']],
    ['Replace value', ['1', '10', '2', '10']],
    ['Remove row', ['1', '2']],
  ]) {
    const step = { ...basic, failure, replacement: '10' }
    const preview = validateRows(source, step, true)
    assert.deepEqual(preview.sample, [
      { row: 2, value: 'x' },
      { row: 4, value: 'z' },
    ])
    assert.equal(source.validations, undefined)
    const result = applyStep(source, step)
    assert.deepEqual(
      result.rows.map((r) => r[1]),
      expected,
    )
    assert.deepEqual(result.validations[0].summary, preview)
    assert.deepEqual(
      (await parse(result)).map((r) => [r.Row, r['Original value'], r.Action]),
      [
        ['2', 'x', failure],
        ['4', 'z', failure],
      ],
    )
  }
  assert.deepEqual(source, table(['1', 'x', '2', 'z']))
})
test('multiple reports survive later sorting, replay, row removal and empty output', async () => {
  const source = table(['x', '3', '2', '10'])
  const steps = [
    { ...basic, failure: 'Remove row' },
    { op: 'Sort', col: 'Value' },
    { ...basic, comparison: 'Less than', value: '3', failure: 'Remove row' },
  ]
  const result = processTables([source], {}, steps)
  assert.deepEqual(result.rows, [['3', '2']])
  assert.deepEqual(
    (await parse(result)).map((r) => [r.Rule, r.Row, r['Original value']]),
    [
      ['1', '1', 'x'],
      ['2', '2', '3'],
      ['2', '3', '10'],
    ],
  )
  assert.equal((await parse(result, 1)).length, 2)
  const all = applyStep(result, {
    ...basic,
    comparison: 'Equals',
    value: '5',
    failure: 'Remove row',
  })
  assert.equal(all.rows.length, 0)
  assert.equal((await parse(all)).length, 4)
  assert.equal((await parse(processTables([source], {}, steps.slice(0, 1)))).length, 1)
  assert.deepEqual(await parse(applyStep(table(['1']), basic)), [])
})
test('report quotes multiline values, protects formulas and keeps all rows across batches', async () => {
  const source = table(['=1+1', ' \t+x', 'comma,"\r\nline', ...Array(2100).fill('あ')])
  const step = { ...basic, failure: 'Replace value', replacement: '=3+4' }
  const result = applyStep(source, step)
  const report = await parse(result)
  assert.equal(report.length, 2103)
  assert.equal(report[0]['Original value'], "'=1+1")
  assert.equal(report[0].Replacement, "'=3+4")
  assert.equal(report[1]['Original value'], "' \t+x")
  assert.equal(report[2]['Original value'], 'comma,"\r\nline')
  assert.equal(report.at(-1).Row, '2103')
  assert.equal(result.validations[0].summary.sample.length, 5)
})
test('invalid configuration fails before any row can be removed', () => {
  const source = table(['x'])
  for (const opts of [
    { kind: 'Invalid' },
    { failure: 'Bad action' },
    { failure: 'Replace value', replacement: '' },
    { comparison: 'invalid' },
    { comparison: 'Between', value: '2', other: '1' },
    { comparison: 'Equals', value: '1.2' },
    { kind: 'List of values', value: '\n ' },
    { kind: 'Date only', comparison: 'Less than', value: '2023-02-29' },
    { kind: 'Text length', comparison: 'Less than', value: '-1' },
    { kind: 'Time only', comparison: 'At most', value: '01:90' },
  ]) {
    assert.throws(() => applyStep(source, { ...basic, failure: 'Remove row', ...opts }))
  }
  assert.deepEqual(source, table(['x']))
})

test('failure reports account for actual UTF-8 byte lengths and reject overflow before changing the table', async () => {
  const first = applyStep(table(['東京', 'München', '🌐']), basic)
  const blob = validationCSV(first.validations)
  assert.equal(first.validations[0].size, blob.size)
  const second = applyStep(first, { ...basic, failure: 'Clear value' })
  assert.equal(second.validations[1].size, validationCSV(second.validations).size)
  assert.equal((await parse(second)).length, 6)
  const nearLimit = {
    ...first,
    validations: [{ ...first.validations[0], size: 100 * 1024 ** 2 - 1 }],
  }
  assert.throws(
    () => applyStep(nearLimit, { ...basic, failure: 'Remove row' }),
    /report is too large/,
  )
  assert.deepEqual(nearLimit.rows, first.rows)
  assert.equal(nearLimit.validations.length, 1)
})
test('table limit of 100,000 failed records produces a complete downloadable report', async () => {
  const t = table(Array.from({ length: 100000 }, (_, i) => 'bad-' + i))
  const result = applyStep(t, { ...basic, failure: 'Remove row' })
  assert.equal(result.rows.length, 0)
  const output = await validationCSV(result.validations).text()
  assert.equal(output.split('\r\n').length, 100001)
  assert.match(output, /\r\n1,100000,Value,bad-99999,Whole number,Any valid value,,,Remove row,$/)
})
