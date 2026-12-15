import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { parse, group, maxBytes } from '../src/csv.ts'
import { archive, line } from '../src/archive.ts'

const read = (text) => parse(Buffer.from(text))
test('preserve records and exact keys', () => {
  const sheet = read('ID,Store\r\n0001,East\r\n\r\n0001,East\r\n,\r\n2, \r\n3,east')
  assert.equal(sheet.blanks, 1)
  const split = group(sheet, 1)
  assert.deepEqual(
    split.groups.map((g) => g.indices),
    [[0, 1], [2], [3], [4]],
  )
  assert.ok(split.similar && split.blank)
  split.groups[2].indices.push(0)
  assert.throws(() => archive(sheet, split), { code: 'CHECK_FAILED' })
})
test('serialize and preserve formula-like strings', () => {
  assert.equal(line(['a,b', 'a"b', '\n', '001']), '"a,b","a""b","\n",001\r\n')
  assert.equal(read('id,col\n1,  =A').formula, true)
  assert.equal(read('id,col\n1,OK').formula, false)
})
test('malformed and ambiguous inputs', () => {
  for (const [text, code] of [
    ['', 'NO_DATA'],
    ['one\nhello', 'ONE_COLUMN'],
    ['a,b\na,"b"c', 'BAD_QUOTE'],
    ['a,b;c\nx,y;z', 'DELIMITER'],
  ]) {
    assert.throws(() => read(text), { code })
  }
})
test('exact input bounds', () => {
  const bytes = Buffer.from('x,y\na,b'.padEnd(maxBytes, 'c'))
  assert.equal(parse(bytes).rows.length, 1)
  assert.throws(() => parse(Buffer.alloc(maxBytes + 1)), { code: 'FILE_LIMIT' })
  const many = read('x,y\n' + '1,a\n'.repeat(100000))
  assert.equal(many.rows.length, 100000)
  const wide = Array.from({ length: 100 }, (_, i) => i).join(',') + '\n'
  const text = wide + (','.repeat(99) + '\n').repeat(20000)
  assert.equal(read(text).rows.length, 20000)
  assert.throws(() => read(text + wide), { code: 'CELL_LIMIT' })
  assert.equal(
    group(read('x,y\n' + Array.from({ length: 200 }, (_, i) => i + ',a').join('\n')), 0).groups
      .length,
    200,
  )
})

const kit = process.env.YEPMIX_ACCEPTANCE
if (kit) {
  const out = mkdtempSync(join(tmpdir(), 'yepmix-test-'))
  for (const folder of readdirSync(kit).filter((n) => /^\d\d-/.test(n))) {
    test(folder, () => {
      const spec = JSON.parse(readFileSync(join(kit, folder, 'case.json')))
      const input = readFileSync(join(kit, folder, 'input.csv'))
      const run = () => {
        const sheet = parse(input)
        const split = group(sheet, spec.keyColumnIndex ?? 1)
        assert.equal(sheet.sep, spec.delimiter)
        if (folder.startsWith('15')) assert.ok(sheet.formula)
        const path = join(out, folder + '.zip')
        writeFileSync(path, archive(sheet, split))
        execFileSync('python3', [join(kit, 'verify.py'), folder, path], { cwd: kit })
      }
      if (spec.error) assert.throws(run, { code: spec.error })
      else run()
    })
  }
}
