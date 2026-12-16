import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import {
  jsonTable,
  parseDelimited,
  applyStep,
  parts,
  encode,
  archive,
  company,
  transforms,
  near,
  processTables,
  loadTables,
  summary,
} from '../src/studio.js'
const sample = parseDelimited('ID,Group,Price\n001,A,10\n002,A,8\n003,B,12\n004,B,14\n005,C,16')
const format = { format: 'csv', delimiter: ',', header: true }
test('nested JSON, JSON lines, literal prototype keys, blanks and ambiguous paths', () => {
  const data = jsonTable(
    '{"data":{"items":[{"name":{"first":"Leo"},"tags":[0,false],"__proto__":"x"},{"id":"002","tags":null}]}}',
    'data.items',
  )
  assert.deepEqual(data.head, ['name.first', 'tags', '__proto__', 'id'])
  assert.deepEqual(data.rows, [
    ['Leo', '[0,false]', 'x', ''],
    ['', '', '', '002'],
  ])
  assert.deepEqual(jsonTable('{"x":0}\n{"x":false}').rows, [['0'], ['false']])
  assert.throws(() => jsonTable('{"a.b":"x","a":{"b":"y"}}'))
  assert.throws(() => jsonTable('{"x":1}', 'constructor'))
})
test('headerless TSV and custom delimiters with multi-line headers preserve escaped data', async () => {
  const a = parseDelimited('001\tvalue\n002\t1', { headers: 0 })
  assert.deepEqual(a.rows[0], ['001', 'value'])
  assert.equal(
    strFromU8(await encode(a, { ...format, header: false, delimiter: '\t' })).replace(
      /^\uFEFF/,
      '',
    ),
    '001\tvalue\r\n002\t1',
  )
  const t = parseDelimited('Report\nID|Memo\n01|"a\nb"\n02|"x|y"', { headers: 2, delimiter: '|' })
  assert.deepEqual(t.prefix, [['Report']])
  const files = unzipSync(await archive(t, { ...format, method: 'Rows per file', amount: 1 }))
  assert.match(strFromU8(files['001.csv']), /Report\r\nID,Memo\r\n01,"a\nb"/)
  assert.equal(t.rows[1][1], 'x|y')
  assert.throws(() => parseDelimited('x;y\nA;B;C', { delimiter: ';' }))
})
test('byte limits include protected cells, multibyte content, quotes, BOM, CRLF and all headers', async () => {
  const t = parseDelimited('Report\nID,Text\n01,"大,小"\n02,"=X()"\n03,"multi\nline"\n04,✓', {
    headers: 2,
  })
  const max = Math.max(
    ...(await Promise.all(
      t.rows.map(async (r) => (await encode({ ...t, rows: [r] }, format)).length),
    )),
  )
  const opts = { ...format, method: 'File size', amount: max }
  const files = unzipSync(await archive(t, opts))
  const rows = Object.values(files).flatMap((b) => {
    assert.ok(b.length <= max)
    return parseDelimited(strFromU8(b), { headers: 2, delimiter: ',' }).rows
  })
  assert.deepEqual(rows, [
    ['01', '大,小'],
    ['02', "'=X()"],
    ['03', 'multi\nline'],
    ['04', '✓'],
  ])
  assert.throws(() => parts(t, { ...opts, amount: max - 1 }))
})
test('balanced file counts, grouping and row chunks preserve order without empty files', () => {
  for (const [method, n, sizes] of [
    ['File count', 3, [2, 2, 1]],
    ['Rows per file', 3, [3, 2]],
    ['Split by column', 1, [2, 2, 1]],
  ]) {
    const p = parts(sample, { method, amount: n, col: 'Group' })
    assert.deepEqual(
      p.map((g) => g.rows.length),
      sizes,
    )
    assert.deepEqual(
      p.flatMap((g) => g.rows),
      sample.rows,
    )
  }
  for (const amount of [0, 1.25, 6, NaN])
    assert.throws(() => parts(sample, { method: 'File count', amount }))
})
test('SQLite export uses text and safely quotes header identifiers', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'yepmix-sqlite-'))
  const path = join(dir, 'test.db')
  const bytes = await encode(
    { head: ['ID', 'id', '"price";'], rows: [['001', '002', '=1']] },
    { format: 'sqlite' },
  )
  await writeFile(path, bytes)
  const db = new DatabaseSync(path, { readOnly: true })
  try {
    assert.deepEqual(Object.values(db.prepare('SELECT * FROM data').get()), ['001', '002', '=1'])
  } finally {
    db.close()
    await unlink(path)
    await rmdir(dir)
  }
})
test('Excel output preserves numbers as text, with no formula evaluation', async () => {
  const t = parseDelimited('ID,X\n0001,=1+1')
  const bytes = await encode(t, { format: 'xlsx', header: true })
  const [[result]] = await loadTables([new File([bytes], 't.xlsx')], {})
  assert.deepEqual(result.rows, t.rows)
})
test('cleaning, split rows, grouping, edit steps and replay preserve the source table', () => {
  const t = parseDelimited('ID,Tags\n01,a|b\n02,b')
  const steps = [
    { op: 'Split into rows', col: 'Tags', value: '|' },
    { op: 'Group and count', col: 'Tags' },
    { op: 'Sort', col: 'Count', desc: true },
  ]
  assert.deepEqual(processTables([t], {}, steps).rows, [
    ['b', '2'],
    ['a', '1'],
  ])
  assert.deepEqual(t.rows, [
    ['01', 'a|b'],
    ['02', 'b'],
  ])
  const split = applyStep(t, { op: 'Split into columns', col: 'Tags', value: '|' })
  assert.deepEqual(split.rows[1], ['02', 'b', 'b', ''])
  assert.deepEqual(summary(sample, 'Price'), {
    Empty: 0,
    Distinct: 5,
    Sum: 60,
    Average: 12,
    Min: 8,
    Max: 16,
  })
  assert.throws(() => applyStep(t, { op: 'Rename column', col: 'Tags', value: 'ID' }))
  assert.throws(() => applyStep(t, { op: 'Transform', col: 'ID', fn: 'constructor' }))
})
test('cross-file duplicate grouping fills missing fields, keeps conflicts and honors distance limits', () => {
  const a = parseDelimited('Name,Email\nAcme,\nAcme,B')
  const b = parseDelimited('Name,Email\nACNE,A\n,other\n,extra')
  const step = {
    op: 'Duplicates',
    col: 'Name',
    rule: 'Combine values',
    distance: '1',
    fold: true,
    skip: true,
  }
  assert.deepEqual(processTables([a, b], {}, [step]).rows, [
    ['Acme | ACNE', 'B | A'],
    ['', 'other'],
    ['', 'extra'],
  ])
  assert.deepEqual(applyStep(a, { ...step, rule: 'Fill blanks' }).rows, [['Acme', 'B']])
  assert.ok(near('Müller', 'Muller', 1))
  assert.ok(!near('out', 'into', 1))
  assert.ok(near('acme', 'acmes', 1))
})
test('local phone, company, URL, email and date operations', () => {
  assert.equal(company('  Acme  Co., Ltd.  '), 'Acme')
  assert.equal(company('株式会社東京'), '東京')
  assert.equal(transforms['Phone numbers']('Mobile (202) 555-0143', 'US'), '+12025550143')
  assert.equal(transforms['Validate date']('2025-02-29'), 'Invalid')
  assert.equal(transforms['Validate date']('2024-02-29'), 'Valid')
  assert.equal(transforms.Domain('https://www.Example.com/a'), 'example.com')
  assert.equal(
    transforms['Extract emails']('abc x@domain.com, y@domain.com'),
    'x@domain.com | y@domain.com',
  )
})
test('diff works on different ID headers and moved records', () => {
  const a = parseDelimited('ID,Qty\n001,3\n002,5')
  const b = parseDelimited('SKU,Qty\n002,6\n003,3')
  assert.deepEqual(processTables([a, b], { diff: true, a: 'ID', b: 'SKU' }, []).rows, [
    ['Removed', '001', '', '', ''],
    ['Changed', '002', 'Qty', '5', '6'],
    ['Added', '003', '', '', ''],
  ])
})
test('skip records, quote output and split by physical lines without breaking a record', async () => {
  const t = parseDelimited('note\nID,Info\n01,"a\nb"\n02,x\n03,y', { skip: 1, delimiter: ',' })
  const groups = parts(t, { method: 'Lines per file', format: 'csv', amount: 2 })
  assert.deepEqual(
    groups.map((g) => g.rows.length),
    [1, 2],
  )
  assert.equal(groups[0].rows[0][1], 'a\nb')
  assert.match(
    strFromU8(await encode(groups[1], { ...format, quotes: true })),
    /"ID","Info"\r\n"02","x"/,
  )
})
test('flat Parquet and JSON Lines round-trip string identifiers', async () => {
  for (const ext of ['parquet', 'jsonl']) {
    const bytes = await encode(sample, { format: ext })
    const [[result]] = await loadTables([new File([bytes], 'data.' + ext)], {})
    assert.deepEqual(result.rows, sample.rows)
    assert.deepEqual(result.head, sample.head)
  }
})
test('SQL text exports escape quotes and preserve string values', async () => {
  const t = { head: ['ID', 'a"b'], rows: [['001', "O'Neill"]] }
  const db = new DatabaseSync(':memory:')
  db.exec('create table data("ID" TEXT,"a""b" TEXT)')
  db.exec(strFromU8(await encode(t, { format: 'sql', dialect: 'SQLite' })))
  assert.deepEqual(Object.values(db.prepare('select * from data').get()), t.rows[0])
  db.close()
})
test('25,000 text partitions remain distinct, numbered and readable, binary limits stay bounded', async () => {
  const rows = Array.from({ length: 25000 }, (_, i) => [String(i), 'x'])
  const input = { head: ['ID', 'Value'], rows }
  const opts = { ...format, method: 'Split by column', col: 'ID' }
  const entries = unzipSync(await archive(input, opts))
  assert.equal(Object.keys(entries).length, 25000)
  assert.match(strFromU8(entries['00001-0.csv']), /0,x$/)
  assert.match(strFromU8(entries['25000-24999.csv']), /24999,x$/)
  assert.throws(() => parts(input, { ...opts, format: 'xlsx' }), /200 groups/)
  assert.throws(() => parts({ ...input, rows: [...rows, ['new', 'x']] }, opts), /25,000/)
})

test('long UTF-8 group names and prefixes fit an extracted file name with extension', async () => {
  const prefix = '倉'.repeat(48)
  const t = { head: ['ID'], rows: [['東'.repeat(65) + '1'], ['東'.repeat(65) + '2']] }
  const entries = unzipSync(
    await archive(t, { ...format, prefix, method: 'Split by column', col: 'ID' }),
  )
  assert.equal(Object.keys(entries).length, 2)
  for (const name of Object.keys(entries)) {
    assert.ok(Buffer.byteLength(name) <= 255 && !name.includes('\ufffd'))
    assert.ok(name.endsWith('.csv'))
  }
})

test('split on literal or mixed delimiters, keep selected fields and replay with fixed width', () => {
  const original = { head: ['Text'], rows: [['A|| ,;B\tC;D'], ['Z'], ['||X||Y||'], ['']] }
  const step = {
    op: 'Split into columns',
    col: 'Text',
    value: '||',
    tab: true,
    comma: true,
    semicolon: true,
    space: true,
    collapse: true,
    limit: '3',
  }
  const result = applyStep(original, step)
  assert.deepEqual(
    result.rows.map((r) => r.slice(1)),
    [
      ['A', 'B', 'C;D'],
      ['Z', '', ''],
      ['', 'X', 'Y||'],
      ['', '', ''],
    ],
  )
  const selected = processTables([original], {}, [{ ...step, keep: [1, 3] }])
  assert.deepEqual(selected.head, ['Text', 'Text 1', 'Text 3'])
  assert.deepEqual(selected.rows[0], ['A|| ,;B\tC;D', 'A', 'C;D'])
  assert.deepEqual(original.head, ['Text'])
  const sample = { head: ['Text'], rows: [['A,,B,']] }
  assert.deepEqual(applyStep(sample, { op: 'Split into rows', col: 'Text', comma: true }).rows, [
    ['A'],
    [''],
    ['B'],
    [''],
  ])
  assert.deepEqual(
    applyStep(sample, { op: 'Split into rows', col: 'Text', comma: true, collapse: true }).rows,
    [['A'], ['B'], ['']],
  )
  for (const v of ['+', '[', ']', '\\', '.*', '$', '{x}', '😀', '#', '|', '||']) {
    const t = { head: ['Text'], rows: [['A' + v + 'B' + v + 'C']] }
    assert.deepEqual(applyStep(t, { ...step, value: v }).rows[0].slice(1), ['A', 'B', 'C'])
  }
  for (const change of [
    { keep: [] },
    { keep: [0] },
    { keep: [2, 2] },
    { keep: [4] },
    { limit: -1 },
    { limit: '1.5' },
    { limit: '101' },
  ]) {
    assert.throws(() => applyStep(original, { ...step, ...change }))
  }
})
test('text operations count Unicode characters, restrict syntax and preserve the source', () => {
  const sample = { head: ['Text'], rows: [['A😀語B'], ['']] }
  const run = (expression) => applyStep(sample, { op: 'Extract text', col: 'Text', expression })
  for (const [expr, expected] of [
    ['LEFT(value, 2)', 'A😀'],
    ['right(value, 3)', '😀語B'],
    ['MID(value,2,2)', '😀語'],
    ['MID(value, 200, 6)', ''],
    ['RIGHT(value,0)', ''],
    ['LEFT(value,99)', 'A😀語B'],
  ]) {
    assert.deepEqual(run(expr).rows, [
      ['A😀語B', expected],
      ['', ''],
    ])
  }
  for (const bad of [
    'RIGHT(value, -1)',
    'LEFT(value, 2, 2)',
    'MID(value,0,2)',
    'LEFT(x, 1)',
    'RIGHT(value, 1) + 3',
    'custom(value)',
    'MID(value, 1)',
  ]) {
    assert.throws(() => run(bad), /Use LEFT/)
  }
})
