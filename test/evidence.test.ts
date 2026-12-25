import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { analyze } from '../src/diff.ts'

function fixture(t: TestContext, source: string, calls: string) {
  const dir = mkdtempSync(join(import.meta.dirname, '.git-evidence-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir })
  git('init', '-q', '-b', 'main')
  writeFileSync(join(dir, 'api.ts'), source)
  writeFileSync(join(dir, 'api.test.ts'), calls)
  git('add', 'api.ts', 'api.test.ts')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    '-c',
    'commit.gpgSign=false',
    'commit',
    '-qm',
    'base',
  )
  return dir
}

test('A candidate-only timeout or state change cannot displace earlier observations', (t) => {
  const source = `let flag = false
    export function f(n: number | string) {
      if (n === "hang") while (true) {}
      if (n === "poison") flag = true
      return flag ? "dirty" : ["old", n]
    }`
  const calls = "import { f } from './api'; f(5); f(10)"
  const dir = fixture(t, source, calls)
  writeFileSync(join(dir, 'api.ts'), source.replace('"old"', '"new"'))
  const literal = analyze(dir, 'main', 'literal').targets[0].samples
  const blind = analyze(dir, 'main', 'blind').targets[0].samples
  assert.equal(literal.length, 2)
  assert.equal(blind.length, 14)
  assert.ok(blind.every((s) => s.result === 'different'))
  assert.deepEqual(
    blind.filter((s) => s.origin === 'baseline'),
    literal,
  )

  for (const candidate of ['f("hang")', 'f("poison")']) {
    writeFileSync(join(dir, 'api.test.ts'), calls + '; ' + candidate)
    const report = analyze(dir, 'main')
    const target = report.targets[0]
    assert.deepEqual(
      target.samples.filter((s) => s.origin !== 'candidate'),
      blind,
    )
    assert.equal(target.status, 'changed')
    assert.equal(report.summary.differences, blind.length)
    assert.equal(report.summary.candidate, 1)
    if (candidate === 'f("hang")') {
      assert.equal(report.summary.inconclusive, 1)
      assert.deepEqual(
        report.holes.map((h) => h.kind),
        ['decision', 'knowledge'],
      )
    }
  }
})

test('A caught missing global cannot count as agreement beside a real URL difference', (t) => {
  const source = `
    export function parse(url: string) {
      try { return new URL(url).host } catch { return 'invalid' }
    }
    export function env() {
      try { return process.cwd() } catch { return 'unavailable' }
    }
    export class Box { size = 1 }
    export enum Color { Red = 1 }
  `
  const calls = "import * as api from './api'; api.parse('https://example.com:8123/'); api.env()"
  const dir = fixture(t, source, calls)
  const after = source
    .replace('.host', '.hostname')
    .replace('process.cwd()', 'process.env.HOME')
    .replaceAll('= 1', '= 2')
  writeFileSync(join(dir, 'api.ts'), after)
  const result = analyze(dir, 'main', 'literal')
  assert.equal(result.summary.sampled, 1)
  assert.equal(result.summary.unknown, 1)
  assert.equal(result.summary.inconclusive, 1)
  const url = result.targets.find((item) => item.name === 'parse')!
  assert.equal(url.status, 'changed')
  assert.equal(url.samples[0].before, '"example.com:8123"')
  assert.equal(url.samples[0].after, '"example.com"')
  assert.equal(result.targets.find((item) => item.name === 'env')?.status, 'unknown')
  assert.deepEqual(
    result.holes
      .filter((hole) => hole.kind === 'knowledge')
      .map((hole) => hole.id)
      .sort(),
    ['api.ts#Box', 'api.ts#Color', 'api.ts#env'],
  )
})

test('A number in the changed code shows a moved boundary, directly and through a caller', (t) => {
  const source = (limit: string, test: string) => `${limit}
    export const fee = (total: number) => (${test} ? 0 : 5)
    export const checkout = (items: { name: string; price: number }[]) =>
      fee(items.reduce((sum, item) => sum + item.price, 0))`
  const calls = `import { fee, checkout } from './api'
    fee(10); fee(60); fee(160); checkout([{ name: 'pen', price: 10 }])`
  const hits = (dir: string, mode: 'full' | 'blind' | 'literal') =>
    analyze(dir, 'main', mode).targets.map((target) => [
      target.name,
      target.samples
        .filter((s) => s.result === 'different')
        .map((s) => [s.args[0], s.origin, s.kind, s.file, s.line].flat()),
    ])
  const pen = (price: number) => ({ name: 'pen', price })

  const dir = fixture(t, source('', 'total >= 50'), calls)
  writeFileSync(join(dir, 'api.ts'), source('const FREE = 50', 'total > FREE'))
  const at = ['generated', 'number', 'api.ts', 2]
  for (const mode of ['full', 'blind'] as const)
    assert.deepEqual(hits(dir, mode), [
      ['fee', [[50, ...at]]],
      ['checkout', [[pen(50), ...at]]],
    ])
  assert.deepEqual(hits(dir, 'literal'), [
    ['fee', []],
    ['checkout', []],
  ])

  const moved = fixture(t, source('const FREE = 100', 'total >= FREE'), calls.replace(' fee(60);', ''))
  writeFileSync(join(moved, 'api.ts'), source('const FREE = 50', 'total >= FREE'))
  const old = ['generated', 'number', 'api.ts', 1]
  assert.deepEqual(hits(moved, 'blind'), [
    ['fee', [[99, ...old]]],
    ['checkout', [[pen(99), ...old]]],
  ])
})

test('A number from the code cannot spoil the inputs tried before it', (t) => {
  const source = `let flag = false
    export function f(n: number) {
      if (n === 777) flag = true
      return flag ? "dirty" : ["old", n]
    }`
  const dir = fixture(t, source, "import { f } from './api'; f(5); f(10)")
  writeFileSync(join(dir, 'api.ts'), source.replace('"old"', '"new"'))
  const { samples } = analyze(dir, 'main').targets[0]
  const rest = samples.filter((s) => s.kind !== 'number')
  assert.equal(rest.length, 14)
  assert.ok(rest.every((s) => s.result === 'different'))
  assert.ok(samples.some((s) => s.kind === 'number' && s.args[0] === 777))
})
