import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test, { type TestContext } from 'node:test'
import { compareTests, pairTests, testExit } from '../src/compare-tests.ts'
import type { Case } from '../src/test-runner.ts'

const input = `import test from 'node:test'
import assert from 'node:assert/strict'
import {value} from '../src/spec.js'
`
function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'compare-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })
  const put = (p: string, s: string) => writeFileSync(join(dir, p), s)
  mkdirSync(join(dir, 'src'))
  mkdirSync(join(dir, 'test'))
  put('package.json', '{"type":"module"}')
  put('src/spec.ts', 'export const value=1')
  put('test/helper.ts', 'export const expected=1')
  put('test/api.test.ts', input + "test('old',()=>assert.equal(value,1))")
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=t@example.invalid',
    '-c',
    'commit.gpgSign=false',
    'commit',
    '-qm',
    'base',
  )
  put('src/spec.ts', 'export const value=2')
  return { dir, put, git }
}

test('The same candidate tests and helpers run on both implementations, including untracked tests', async (t) => {
  const { dir, put, git } = fixture(t)
  put('test/helper.ts', 'export const expected=2')
  git('add', 'test/helper.ts')
  put(
    'test/api.test.ts',
    input +
      `import {expected} from './helper.ts'
test('now',async()=>assert.equal(await Promise.resolve(value),expected))
test('unchanged',()=>assert.ok(value))
test('old behavior',()=>assert.equal(value,1))
test('broken',()=>assert.equal(value,5))`,
  )
  put(
    'new.spec.mjs',
    "import test from 'node:test'; import assert from 'node:assert/strict'; test('new',()=>assert.equal(process.env.OPENAI_API_KEY,undefined))",
  )
  const status = git('status', '--porcelain')
  const report = await compareTests(dir, 'main')
  assert.deepEqual(report.files, ['new.spec.mjs', 'test/api.test.ts'])
  assert.deepEqual(report.summary, { distinguishes: 1, passing: 2, regression: 1, failing: 1, unknown: 0 })
  assert.equal(report.tests.find((r) => r.name === 'now')?.result, 'distinguishes')
  assert.equal(testExit(report), 1)
  assert.equal(git('status', '--porcelain'), status)
})

test('CLI requires real assertions, distinguishes expectations and reports a machine-readable witness', (t) => {
  const { dir, put } = fixture(t)
  put('test/api.test.ts', input + "test('now',()=>assert.equal(value,2))")
  put('test/bad.test.ts', "import './missing.ts'")
  const cli = resolve(import.meta.dirname, '../bin/ax')
  const run = (expect: string) =>
    spawnSync(process.execPath, [cli, 'test', 'main', 'test/api.test.ts', '--expect', expect, '--json'], {
      cwd: dir,
      encoding: 'utf8',
    })
  const result = run('different')
  assert.equal(result.status, 0, result.stderr || result.stdout)
  const report = JSON.parse(result.stdout)
  assert.equal(report.tests[0].before[0].status, 'assertion')
  assert.equal(report.tests[0].after[0].status, 'pass')
  assert.equal(run('same').status, 1)
})

test('An import failure, empty file, skip, TODO, throw and failing hook remain gaps beside a real witness', async (t) => {
  const { dir, put } = fixture(t)
  put(
    'test/api.test.ts',
    input +
      `
test('witness',()=>assert.equal(value,2))
test.skip('later',()=>{})
test.todo('planned')
test('error',()=>{throw Error('no fixture')})`,
  )
  put('test/empty.test.ts', 'export {}')
  put('test/import.test.ts', "import './missing.ts'")
  put('test/hook.test.ts', input + "test.beforeEach(()=>assert.fail('bad setup'));test('hook',()=>{})")
  const report = await compareTests(dir, 'main')
  assert.equal(testExit(report), 3)
  assert.equal(report.summary.distinguishes, 1)
  assert.equal(report.summary.unknown, 6, JSON.stringify(report.tests))
  assert.equal(report.summary.failing, 0)
  assert.match(report.tests.map((t) => t.reason).join(' '), /missing.ts/)
})

test('No candidate tests, timeout and invalid paths cannot certify a comparison', async (t) => {
  const { dir, put } = fixture(t)
  rmSync(join(dir, 'test/api.test.ts'))
  assert.equal(testExit(await compareTests(dir, 'main')), 3)
  await assert.rejects(compareTests(dir, 'main', ['src/spec.ts']), /candidate Node test/)
  put('test/hang.test.ts', "import test from 'node:test'; test('hang',()=>{while(true){}})")
  const report = await compareTests(dir, 'main', [], 350)
  assert.equal(testExit(report), 3)
  assert.match(report.tests[0].reason, /timed out/)
})

test('A production module named test.ts must remain different across the two copies', async (t) => {
  const { dir, put, git } = fixture(t)
  put('src/test.ts', 'export const value=1')
  git('add', 'src/test.ts')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=t@example.org',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'module',
  )
  put('src/test.ts', 'export const value=2')
  put('test/api.test.ts', input.replace('spec.js', 'test.js') + "test('now',()=>assert.equal(value,2))")
  const report = await compareTests(dir, 'main', ['test/api.test.ts'])
  assert.equal(report.summary.distinguishes, 1)
})

test('Repeated, missing and unstable results never stand in for paired evidence', () => {
  const ok: Case = { file: 'one.test.js', name: 'case', line: 4, column: 1, status: 'pass', reason: '' }
  const bad: Case = { ...ok, status: 'assertion', reason: 'wrong' }
  assert.equal(pairTests([[bad], [{ ...bad, reason: 'another error' }], [ok], [ok]])[0].result, 'unknown')
  for (const run of [[], [ok, ok], [bad]]) {
    assert.equal(pairTests([[ok], run, [bad], [bad]])[0].result, 'unknown')
  }
})
