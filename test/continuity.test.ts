import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
const cli = join(import.meta.dirname, '../src/cli.ts')
const authority = ['--by', 'Owner', '--source', 'review/42', '--scope', 'solo', '--why', 'give X a chance']
function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), 'jibe-memory-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const put = (name: string, text: string) => writeFileSync(join(cwd, name), text)
  const run = (...args: string[]) => {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' })
    return { code: r.status, text: r.stdout + r.stderr }
  }
  const git = (...args: string[]) => execFileSync('git', args, { cwd })
  git('init', '-qb', 'main')
  const commit = () => {
    git('add', '-A')
    git(
      '-c',
      'user.name=test',
      '-c',
      'user.email=test@example.com',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'step',
    )
  }
  return { cwd, put, run, commit, file: join(cwd, 'decisions.jsonl') }
}
test('Explicit scoped decisions work without a diff and replay even on a clean checkout', (t) => {
  const { put, run, commit, file } = fixture(t)
  put('rules.ts', "export function next(a:string,b:string){ return 'X' }")
  commit()
  const cmd = [
    'answer',
    'Loser opens',
    '--expr',
    'rules.ts#next("X","O")',
    '--want',
    '"X"',
    '--reject',
    '"O"',
    ...authority,
  ]
  const r = run(...cmd)
  assert.equal(r.code, 0, r.text)
  const record = JSON.parse(readFileSync(file, 'utf8'))
  assert.equal(record.cases.length, 1)
  assert.equal(record.cases[0].reject, '"O"')
  assert.equal(record.scope, 'solo')
  assert.equal(record.why, 'give X a chance')
  commit()
  const clean = run('ask', 'HEAD')
  assert.equal(clean.code, 0, clean.text)
  assert.match(clean.text, /Loser opens/)
  assert.match(clean.text, /review\/42/)
  put('rules.ts', "export function next(a:string,b:string){ return 'O' }")
  commit()
  for (const args of [['ask', 'HEAD'], ['--run'], ['test', 'HEAD'], ['diff', 'HEAD']]) {
    const result = run(...args)
    assert.equal(result.code, 1, result.text)
    assert.match(result.text, /BREAKS A DECISION/)
  }
})
test('A clean decision cannot hide an unobserved caller, and bare jibe never runs it', (t) => {
  const { put, run, commit, cwd } = fixture(t)
  assert.match(run().text, /first commit/i)
  put('rules.ts', "export function next(){ return 'X' }")
  put('play.ts', "import {next} from './rules.ts'; console.log(next())")
  commit()
  const a = run('answer', 'Loser opens', '--expr', 'rules.ts#next()', '--want', '"X"', ...authority)
  assert.equal(a.code, 0, a.text)
  commit()
  put('play.ts', "import {writeFileSync} from 'node:fs';writeFileSync('effect','');console.log('O')")
  const plain = run()
  assert.equal(plain.code, 0, plain.text)
  assert.match(plain.text, /Loser opens/)
  assert.match(plain.text, /play.ts/)
  assert.match(plain.text, /jibe --run/)
  assert.equal(existsSync(join(cwd, 'effect')), false)
  assert.equal(JSON.parse(run('--json').text).ran, false)
  for (const args of [['ask', 'HEAD'], ['--run']]) {
    const out = run(...args)
    assert.equal(out.code, 3, out.text)
    assert.match(out.text, /play.ts/)
    assert.doesNotMatch(out.text, /Nothing to decide/)
  }
})
test('An example can go stale independently of an approved property. A proposal has no veto', (t) => {
  const { put, run, commit } = fixture(t)
  // Change the game while keeping the approved checker stable.
  put(
    'check.ts',
    "import {possible, example} from './game.ts'; export function beatable(){return {holds:possible,cases:126}}; export function wins(){return example}",
  )
  const policy = (holds: boolean, wins: boolean) =>
    put('game.ts', 'export const possible=' + holds + ', example=' + wins)
  policy(true, true)
  commit()
  const args = [
    'answer',
    'Beginner chance',
    '--property',
    'check.ts#beatable("O")',
    '--witness',
    'check.ts#wins([2,7,8,9])',
    ...authority,
  ]
  const approved = run(...args, '--status', 'approved')
  assert.equal(approved.code, 0, approved.text)
  commit()
  policy(true, false)
  const stale = run('ask', 'HEAD')
  assert.doesNotMatch(stale.text, /Decision check edited/)
  assert.match(stale.text, /STALE WITNESS/)
  assert.match(stale.text, /126 cases/)
  assert.doesNotMatch(stale.text, /BREAKS A DECISION/)
  policy(false, false)
  const broken = run('ask', 'HEAD')
  assert.match(broken.text, /BREAKS A DECISION/)
  assert.equal(broken.code, 1)
  const other = fixture(t)
  other.put('check.ts', 'export function beatable(){return false};export function wins(){return false}')
  other.commit()
  const proposed = other.run(...args)
  assert.equal(proposed.code, 0, proposed.text)
  const result = other.run('ask', 'HEAD')
  assert.match(result.text, /PROPOSED/)
  assert.doesNotMatch(result.text, /BREAKS A DECISION/)
  assert.equal(result.code, 3)
})
test('An answer never silently expands from one example into generated cases', (t) => {
  const { put, run, commit, file } = fixture(t)
  put('api.ts', 'export function f(n:number){return n}')
  put('example.ts', 'import {f} from "./api.ts"; f(1)')
  commit()
  put('api.ts', 'export function f(n:number){return n+1}')
  const r = run('answer', 'HEAD', 'case', '--keep', 'after', ...authority)
  assert.equal(r.code, 2, r.text)
  assert.match(r.text, /--expr/)
  assert.equal(existsSync(file), false)
  for (const expr of ['api.ts#f(process.exit())', '../api.ts#f(4)', 'api.ts#f(1);f(2)']) {
    const bad = run('answer', 'case', '--expr', expr, '--want', '2', ...authority)
    assert.equal(bad.code, 2, bad.text)
  }
  assert.equal(existsSync(file), false)
})

test('Owners can specify multiple cases without implicitly approving variations', (t) => {
  const { run, put, commit, file } = fixture(t)
  put('f.ts', 'export function f(s:string){return s}')
  commit()
  const setup = [
    'answer',
    'Identity',
    '--expr',
    'f.ts#f("X")',
    '--want',
    '"X"',
    '--expr',
    'f.ts#f("O")',
    ...authority,
  ]
  assert.equal(run(...setup).code, 2)
  assert.equal(existsSync(file), false)
  const save = run(...setup, '--want', '"O"')
  assert.equal(save.code, 0, save.text)
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).cases.length, 2)
  const result = run('ask', 'HEAD', '--json')
  assert.equal(JSON.parse(result.text).kept.length, 2)
  commit()
  put('f.ts', "export function f(s:string){return 'X'}")
  const partial = run('ask', 'HEAD')
  assert.equal(partial.code, 1, partial.text)
  assert.match(partial.text, /BREAKS A DECISION  Identity/)
  assert.doesNotMatch(partial.text, /HOLDS  Identity/)
  assert.match(partial.text, /1 of 2 calls/)
})

test('A revised witness can stand for the same property, but a rewritten checker cannot hide a break', (t) => {
  const { cwd, run, put, commit, file } = fixture(t)
  mkdirSync(join(cwd, 'test'))
  put('policy.ts', 'export const value=1')
  put(
    'test/check.ts',
    "import {value} from '../policy.ts'; export function holds(){return value>0}; export function witness(n:number){return value===n}",
  )
  commit()
  const save = run(
    'answer',
    'Positive',
    '--property',
    'test/check.ts#holds()',
    '--status',
    'approved',
    '--witness',
    'test/check.ts#witness(1)',
    ...authority,
  )
  assert.equal(save.code, 0, save.text)
  commit()
  put('policy.ts', 'export const value=2')
  const r = JSON.parse(readFileSync(file, 'utf8'))
  r.witness.args = [2]
  writeFileSync(file, JSON.stringify(r) + '\n')
  const kept = run('ask', 'HEAD', '--json')
  const out = JSON.parse(kept.text)
  assert.equal(out.edited.length, 0)
  assert.equal(out.kept.length, 1)
  assert.equal(out.stale.length, 0)
  put('policy.ts', 'export const value=-1')
  put('test/check.ts', 'export function holds(){return true}')
  const broken = run('ask', 'HEAD')
  assert.equal(broken.code, 1, broken.text)
  assert.match(broken.text, /BREAKS A DECISION/)
  assert.match(broken.text, /Decision check edited/)
})

test('An example without an approved property leaves an open question when it changes', (t) => {
  const { run, put, commit } = fixture(t)
  put('play.ts', 'export function wins(){return true}')
  commit()
  const r = run('answer', 'Winning example', '--witness', 'play.ts#wins()', ...authority)
  assert.equal(r.code, 0, r.text)
  commit()
  put('play.ts', 'export function wins(){return false}')
  const o = run('ask', 'HEAD')
  assert.equal(o.code, 3)
  assert.match(o.text, /No property was recorded/)
  assert.doesNotMatch(o.text, /BREAKS A DECISION/)
})

test('A property keeps its checker across commits, even outside the test tree', (t) => {
  const { run, put, commit, file } = fixture(t)
  put('game.ts', 'export const wins=1')
  put('check.ts', "import {wins} from './game.ts'; export function beatable(){ return wins>0 }")
  commit()
  const saved = run('answer', 'Beatable', '--property', 'check.ts#beatable()', ...authority)
  assert.equal(saved.code, 0, saved.text)
  commit()
  assert.equal(run('--run').code, 0)
  put('game.ts', 'export const wins=0')
  put('check.ts', 'export function beatable(){return true}')
  const uncommitted = run('ask', 'HEAD')
  assert.match(uncommitted.text, /Decision check edited/)
  assert.match(uncommitted.text, /beatable\(\) → false/)
  assert.equal(uncommitted.code, 3)
  commit()
  const clean = run('--run')
  assert.equal(clean.code, 3, clean.text)
  assert.match(clean.text, /check.ts.*changed/i)
  assert.doesNotMatch(clean.text, /beatable\(\) → true|HOLDS/)
  assert.match(JSON.parse(readFileSync(file, 'utf8')).checkSha256, /^[a-f0-9]{64}$/)
})

test('A legacy property is compared with its recorded checker even after a later commit', (t) => {
  const { cwd, put, run, commit, file } = fixture(t)
  mkdirSync(join(cwd, 'test'))
  put('game.ts', 'export const wins=1')
  put('test/solo.ts', "import {wins} from '../game.ts'; export function holds(){return wins>0}")
  commit()
  const args = ['answer', 'Beatable', '--property', 'test/solo.ts#holds()', ...authority]
  assert.equal(run(...args).code, 0)
  const legacy = JSON.parse(readFileSync(file, 'utf8'))
  delete legacy.checkSha256
  writeFileSync(file, JSON.stringify(legacy) + '\n')
  commit()
  assert.equal(run('--run').code, 0)
  put('game.ts', 'export const wins=0')
  put('test/solo.ts', 'export function holds(){return true}')
  commit()
  put('game.ts', 'export const wins=0; export function f(){return true}')
  assert.equal(
    run('answer', 'Another rule', '--expr', 'game.ts#f()', '--want', 'true', ...authority).code,
    0,
  )
  commit()
  const check = run('--run')
  assert.equal(check.code, 3, check.text)
  assert.match(check.text, /solo.ts.*changed/i)
  assert.doesNotMatch(check.text, /holds\(\) → true/)
})

test('JSON decisions ignore object key order and preserve array order', (t) => {
  const { put, run, commit } = fixture(t)
  put('f.ts', 'export function f(){return {y:0,x:[{a:1,b:2},3]}}')
  commit()
  const args = [
    'answer',
    'Object',
    '--expr',
    'f.ts#f()',
    '--want',
    '{"x":[{"b":2,"a":1},3],"y":0}',
    ...authority,
  ]
  assert.equal(run(...args).code, 0)
  commit()
  const same = run('ask', 'HEAD')
  assert.equal(same.code, 0, same.text)
  put('f.ts', 'export function f(){return {x:[3,{a:1,b:2}],y:0}}')
  assert.equal(run('ask', 'HEAD').code, 1)
  const rejectsSame = run(...args, '--reject', '{"y":0,"x":[{"a":1,"b":2},3]}')
  assert.equal(rejectsSame.code, 2)
})

test('An expected exception is distinct from returning its text or failing to run', (t) => {
  const { put, run, commit } = fixture(t)
  put('f.ts', 'export function f(){throw new TypeError("invalid")}')
  commit()
  const args = ['answer', 'Invalid input', '--expr', 'f.ts#f()', '--throws', 'TypeError', ...authority]
  assert.equal(run(...args, '--want', 'false').code, 2)
  const save = run(...args)
  assert.equal(save.code, 0, save.text)
  commit()
  const valid = run('ask', 'HEAD')
  assert.equal(valid.code, 0, valid.text)
  put('f.ts', 'export function f(){return \'throws TypeError("invalid")\'}')
  assert.equal(run('ask', 'HEAD').code, 1)
  put('f.ts', 'export function f(){throw new RangeError("invalid")}')
  assert.equal(run('ask', 'HEAD').code, 1)
  put('f.ts', 'export function f(){return missingGlobal()}')
  assert.equal(run('ask', 'HEAD').code, 3)
})
