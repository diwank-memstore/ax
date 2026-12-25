import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { cli, repo, price, shop } from './repo.ts'

const exact = [
  'answer',
  'One item costs two',
  '--mdx',
  '--expr',
  'src/price.ts#price(1)',
  '--want',
  '2',
  '--reject',
  '3',
  '--by',
  'Shop owner',
  '--source',
  'Review 42',
  '--why',
  'Include the one dollar fee.',
]
const file = 'src/price.decisions.mdx'

test('One observed call becomes a decision that survives losing the original test', async (t) => {
  const { cwd, put, commit, jibe } = repo(t, shop)
  put('src/price.ts', price(2))
  const start = await jibe(['diff', 'main', '--json'])
  assert.equal(start.code, 0, start.err)
  assert.ok(JSON.parse(start.out).summary.differences > 1)
  assert.ok(!existsSync(join(cwd, file)))
  const written = await jibe(exact)
  assert.equal(written.code, 0, written.err)
  const mdx = readFileSync(join(cwd, file), 'utf8')
  assert.match(mdx, /src\/price.ts#price\(1\)\nreturns 2\nrejects 3/)
  assert.ok(!existsSync(join(cwd, 'decisions.jsonl')))
  const first = await jibe(['ask', 'main', '--json'])
  assert.equal(first.code, 1)
  const data = JSON.parse(first.out)
  assert.equal(data.broken.length, 1)
  assert.equal(data.questions[0].open, JSON.parse(start.out).summary.differences - 1)
  assert.equal(data.questions[0].example.origin, 'generated')
  assert.equal((await jibe(exact)).code, 2)
  assert.equal(readFileSync(join(cwd, file), 'utf8'), mdx)
  rmSync(join(cwd, 'test/shop.test.ts'))
  commit({ 'src/price.ts': price(1) })
  const holds = await jibe(['diff', 'main'])
  assert.equal(holds.code, 0)
  assert.match(holds.out, /HOLDS/)
  put('src/price.ts', price(2))
  const breaks = await jibe(['diff', 'main'])
  assert.equal(breaks.code, 1)
  assert.match(breaks.out, /^BREAKS A DECISION/)
  assert.doesNotMatch(breaks.out, /Nothing was compared/)
  assert.match(breaks.out, /wanted 2, got 3/)
  put(file, mdx.replace('returns 2\nrejects 3', 'returns 3'))
  const edit = await jibe(['ask', 'main'])
  assert.equal(edit.code, 1)
  assert.match(edit.out, /EDITS A DECISION/)
  assert.match(edit.out, /wanted 2, got 3/)
  assert.doesNotMatch(edit.out, /HOLDS/)
  rmSync(join(cwd, file))
  const deletion = await jibe(['diff', 'main'])
  assert.equal(deletion.code, 1)
  assert.match(deletion.out, /EDITS A DECISION/)
  assert.match(deletion.out, /wanted 2, got 3/)
})

test('Multiple decisions share a file. An invalid section or link cannot hide a check.', async (t) => {
  const { cwd, put, jibe } = repo(t, shop)
  assert.equal((await jibe(exact)).code, 0)
  const second = [
    'answer',
    'No items cost one',
    '--mdx',
    '--expr',
    'src/price.ts#price(0)',
    '--want',
    '1',
    '--by',
    'Shop owner',
    '--source',
    'Review 43',
  ]
  assert.equal((await jibe(second)).code, 0)
  const replay = await jibe(['ask', 'main', '--json'])
  assert.equal(JSON.parse(replay.out).kept.length, 2)
  const good = readFileSync(join(cwd, file), 'utf8')
  put(file, good + '\n{throw new Error("must not run")}\n')
  assert.equal((await jibe(['ask', 'main'])).code, 2)
  rmSync(join(cwd, file))
  symlinkSync('price.ts', join(cwd, file))
  assert.equal((await jibe(exact)).code, 2)
  assert.equal(readFileSync(join(cwd, 'src/price.ts'), 'utf8'), price(1))
})

test('An unavailable review keeps the measured difference and writes no decision', (t) => {
  const { cwd, put } = repo(t, shop)
  put('src/price.ts', price(2))
  const run = (args: string[]) =>
    spawnSync(process.execPath, [cli, ...args, '--ai', '--json'], {
      cwd,
      env: { ...process.env, OPENAI_API_KEY: '' },
      encoding: 'utf8',
    })
  const review = run(['ask', 'main'])
  assert.equal(review.status, 3)
  assert.match(review.stderr, /unavailable/)
  assert.equal(JSON.parse(review.stdout).questions[0].example.before, '2')
  assert.equal(run(exact).status, 3)
  assert.ok(!existsSync(join(cwd, file)))
})

test('The checked-in scope.paths decision catches the existing fault without test inputs', async (t) => {
  const source = (name: string) => readFileSync(join(import.meta.dirname, '..', name), 'utf8')
  const paths = source('src/paths.ts')
  const files: Record<string, string> = { 'src/paths.ts': paths }
  const decision = 'src/paths.decisions.mdx'
  if (existsSync(join(import.meta.dirname, '..', decision))) files[decision] = source(decision)
  const { jibe, put } = repo(t, files)
  assert.match((await jibe(['ask', 'main'])).out, /HOLDS/)
  put('src/paths.ts', paths.replace('!testPath(p) &&', "!testPath(p) && !p.endsWith('/spec.ts') &&"))
  const diff = await jibe(['diff', 'main', '--json'])
  assert.equal(diff.code, 1)
  const result = JSON.parse(diff.out)
  assert.equal(result.summary.attempts, 0)
  assert.equal(result.decisions.broken[0].id, 'src/paths.ts#production')
  assert.equal(result.decisions.broken[0].got, 'false')
  assert.match(result.notes.join(' '), /Saved decisions ran separately/)
})
