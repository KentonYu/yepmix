import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { planLarge, prepareLarge } from '../src/largeCsv.ts'
import { crc32 } from '../src/storedZip.ts'

const opts = { delimiter: ',', headers: 1, skip: 0, prefix: '', amount: 2, method: 'rows' }
async function read(t, o = {}) {
  const result = await prepareLarge(new Blob([t]), { ...opts, ...o })
  const files = unzipSync(new Uint8Array(await result.zip.arrayBuffer()))
  return Object.values(files).map((b) => Buffer.from(b).toString())
}
test('large split recognizes quoted CRLF, doubled quotes, unicode, bare CR, blanks and EOF at any block boundary', async () => {
  const head = '\uFEFFreport\r\nID,Note\r\n'
  const rows = ['01,"a\r\nb"\r\n', '02,"α""字"\r', '\n', '04,end\n', '05,"tail"']
  // A bare CR immediately followed by LF is one separator.
  rows[2] = '\r'
  const file = new Blob([head, ...rows])
  for (let block = 1; block <= file.size; block++) {
    const r = await planLarge(file, { ...opts, headers: 2 }, () => {}, block)
    assert.equal(r.rows, 5)
    assert.deepEqual(
      r.parts.map((p) => p.rows),
      [2, 2, 1],
    )
    for (const [i, part] of r.parts.entries())
      assert.deepEqual(
        Buffer.from(await file.slice(part.start, part.end).arrayBuffer()),
        Buffer.from(rows.slice(i * 2, i * 2 + 2).join('')),
      )
  }
  assert.deepEqual(await read(head + rows.join(''), { headers: 2 }), [
    head + rows[0] + rows[1],
    head + rows[2] + rows[3],
    head + rows[4],
  ])
})
test('file count is exact and balanced, preserving order and the final line ending', async () => {
  const t = 'n\n1\n2\n3\n4\n5\n6\n7\n8\n'
  assert.deepEqual(await read(t, { method: 'files', amount: 3 }), [
    'n\n1\n2\n3\n',
    'n\n4\n5\n6\n',
    'n\n7\n8\n',
  ])
  await assert.rejects(() => read(t, { method: 'files', amount: 9 }))
  assert.deepEqual(await read('n\n1\n2', { headers: 0, method: 'files', amount: 3 }), [
    'n\n',
    '1\n',
    '2',
  ])
})
test('line mode counts physical lines, never cuts a record, tolerates quoted CR and LF', async () => {
  const r = '1,"note\ntext\rnote\r\nmore"\r\n'
  assert.deepEqual(await read('id,val\r\n' + r + '2,x\r\n3,z\r\n', { method: 'lines' }), [
    'id,val\r\n' + r,
    'id,val\r\n2,x\r\n3,z\r\n',
  ])
})
test('byte mode includes BOM, repeated header, original newlines and multibyte sequences', async () => {
  const t = '\ufeffignore\r\nh\n☃\nB\n'
  assert.deepEqual(await read(t, { skip: 1, method: 'bytes', amount: 9 }), [
    '\ufeffh\n☃\n',
    '\ufeffh\nB\n',
  ])
  await assert.rejects(() => read(t, { skip: 1, method: 'bytes', amount: 8 }), /exceeds/)
  assert.deepEqual(await read('\ufeff01\n02', { headers: 0, amount: 1 }), [
    '\ufeff01\n',
    '\ufeff02',
  ])
})
test('rejects invalid parameters, corrupt quotes, invalid UTF-8 and excessive ZIP entries', async () => {
  for (const t of ['x\n"broken', 'x\na"', 'x\n"end"x', 'x\n', '', new Uint8Array([65, 10, 255])])
    await assert.rejects(() => read(t))
  for (const bad of [
    { skip: -1 },
    { headers: -1 },
    { amount: 0 },
    { amount: 1.2 },
    { delimiter: '"' },
    { delimiter: '\n' },
    { method: 'bad' },
  ])
    await assert.rejects(() => read('A\nB', bad))
  await assert.rejects(() => read('h\n' + 'v\n'.repeat(10001), { amount: 1 }), /10,000/)
})
test('local fingerprint covers middle bytes, warning propagates and filenames stay within the ZIP', async () => {
  const a = await prepareLarge(new Blob(['A|B\n1|"=X"']), {
    ...opts,
    delimiter: '|',
    prefix: '../../日本',
  })
  const b = await prepareLarge(new Blob(['A|B\n2|"=X"']), { ...opts, delimiter: '|' })
  assert.equal(a.warning, true)
  assert.equal(a.digest.size, 32)
  assert.notDeepEqual(await a.digest.arrayBuffer(), await b.digest.arrayBuffer())
  assert.match(a.groups[0].name, /^_+日本-001.csv$/)
  assert.equal(crc32(Buffer.from('56789'), crc32(Buffer.from('1234'))), 0xcbf43926)
})
test('a CSV record can cross multiple input blocks without being truncated', async () => {
  const row = '"' + 'ab'.repeat(4300000) + '\r\nlast"\r\n'
  const out = await read('A\r\n' + row + 'z', { amount: 1 })
  assert.equal(out[0].length, 3 + row.length)
  assert.equal(out[1], 'A\r\nz')
})

test('grouping preserves escaped quotes, Unicode, multiline keys, blanks and repeated values across all block boundaries', async () => {
  const o = { ...opts, method: 'column', amount: 2, delimiter: ';', skip: 1 }
  const head = '\ufeffReport\r\nID;Value\r\n'
  const a = '01;"a;""😃\r\nb"\r\n',
    b = '02;\r\n',
    c = '03;"a;""😃\r\nb"\r\n',
    d = '04;=x'
  const file = new Blob([head, a, b, c, d])
  for (let size = 1; size <= file.size; size++) {
    const r = await planLarge(file, o, () => {}, size)
    assert.deepEqual(r.runs.keys, ['a;"😃\r\nb', '', '=x'])
    assert.deepEqual(r.runs.counts, [2, 1, 1])
    assert.equal(r.warning, true)
  }
  const prefix = '\ufeffID;Value\r\n'
  assert.deepEqual(await read(head + a + b + c + d, o), [prefix + a + c, prefix + b, prefix + d])
})
test('column mode coalesces alternating runs without mixing groups or reordering rows', async () => {
  const rows = Array.from({ length: 75000 }, (_, i) => (i % 3) + ',' + i + '\n')
  const result = await read('k,v\n' + rows.join(''), { method: 'column', amount: 1 })
  assert.equal(result.length, 3)
  result.forEach((csv, i) =>
    assert.equal(csv, 'k,v\n' + rows.filter((_, j) => j % 3 === i).join('')),
  )
})
test('column limits reject missing fields and unsafe group counts, filenames have unique safe numbers', async () => {
  const o = { ...opts, method: 'column', amount: 2, prefix: '测'.repeat(48) }
  await assert.rejects(() => read('ID,Group\n1', o), /columns/)
  await assert.rejects(() => read('ID,Group\n1,' + 'a'.repeat(4097), o), /4 KiB/)
  await assert.rejects(
    () => read('ID,Group\n' + Array.from({ length: 25001 }, (_, i) => '1,' + i + '\n').join(''), o),
    /25,000/,
  )
  const r = await prepareLarge(new Blob(['ID,Group\n1,../x\n2,..\\x\n3,' + '字'.repeat(300)]), o)
  assert.equal(new Set(r.groups.map((g) => g.name)).size, 3)
  for (const g of r.groups) assert.ok(Buffer.byteLength(g.name) <= 255 && !/[\\/]/.test(g.name))
})

test('bounded header menu counts skipped blank records and the last header, allows duplicate names', async () => {
  const { columnChoices } = await import('../src/csv.ts')
  const b = new Blob(['\ufeff\r\n"multi\r\nline"\n"X,Y",X,X\n1,2,3'])
  assert.deepEqual(
    (await columnChoices(b, ',', 1, 2)).map((c) => c.label),
    ['1 · X,Y', '2 · X', '3 · X'],
  )
  for (const [file, skip, headers] of [
    [b, 0, 0],
    [b, 1, 1001],
    [b, 1, 1],
    [new Blob(['a,'.repeat(100) + 'z\n']), 0, 1],
    [new Blob(['a,' + 'z'.repeat(140000) + '\n']), 0, 1],
  ]) {
    assert.deepEqual(await columnChoices(file, ',', skip, headers), [])
  }
})
test('compact ZIP preserves BOM, quoted and interleaved rows, CRC and byte counts', async () => {
  const header = '\ufeffKey|ID\r\n'
  const rows = Array.from({ length: 615 }, (_, i) => (i % 205) + '|"x\r\n' + i + '"\r\n')
  for (const method of ['column', 'rows']) {
    const r = await prepareLarge(new Blob([header, ...rows]), {
      ...opts,
      method,
      amount: method === 'column' ? 1 : 3,
      delimiter: '|',
    })
    const buf = new Uint8Array(await r.zip.arrayBuffer())
    const zip = unzipSync(buf)
    const view = new DataView(buf.buffer)
    let offset = 0
    assert.equal(r.groups.length, 205)
    for (const [i, g] of r.groups.entries()) {
      assert.equal(g.size, zip[g.name].length)
      assert.equal(view.getUint32(offset + 14, true), crc32(zip[g.name]))
      assert.equal(
        Buffer.from(zip[g.name]).toString(),
        header +
          (method === 'column'
            ? [rows[i], rows[205 + i], rows[410 + i]]
            : rows.slice(3 * i, 3 * i + 3)
          ).join(''),
      )
      offset += 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true) + g.size
    }
    assert.equal(view.getUint32(offset, true), 0x02014b50)
  }
})
test('large input guard precedes reading, newline-leading formulas require confirmation', async () => {
  await assert.rejects(() => planLarge({ size: 16 * 1024 ** 3 + 1 }, opts), /16 GiB/)
  const r = await planLarge(new Blob(['ID,x\n01,"\r\n=1"']), opts)
  assert.equal(r.warning, true)
})
