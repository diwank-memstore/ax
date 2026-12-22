import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { describe, judge, lineDiff, tryBoth, type Run } from '../src/try.ts'

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'ax-try-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })
  const put = (file: string, text: string) => {
    mkdirSync(join(dir, file, '..'), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  put('package.json', '{"type":"module"}')
  put('.gitignore', 'node_modules/\n')
  put('lib/api.ts', 'export class Count { constructor(private n = 0) {} async up() { return (this.n += 1) } }')
  symlinkSync('api.ts', join(dir, 'lib/link.ts'))
  mkdirSync(join(dir, 'node_modules'))
  symlinkSync('../lib', join(dir, 'node_modules/linked'))
  git('init', '-q', '-b', 'main')
  git('add', '-A')
  const id = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgSign=false']
  git(...id, 'commit', '-qm', 'base')
  put('lib/api.ts', 'export class Count { constructor(private n = 0) {} async up() { return (this.n += 2) } }')
  return { dir, git }
}

test('One probe compares stateful async code and leaves the checkout alone', async (t) => {
  const { dir, git } = fixture(t)
  const state = git('status', '--porcelain')
  const probe = `import { Count } from './link.js'
    const c = new Count(); await c.up(); console.log('steady'); console.log(await c.up())`
  const trial = await tryBoth(join(dir, 'lib'), 'main', probe)
  assert.equal(trial.verdict, 'different')
  assert.deepEqual([trial.before.out, trial.after.out], ['steady\n2\n', 'steady\n4\n'])
  assert.match(describe(trial, 'same'), /- 2\n  \+ 4\nSURPRISE/)
  assert.match(describe(trial, 'different'), /As you predicted/)
  assert.equal(git('status', '--porcelain'), state)
})

test('Loading the live checkout from both copies is not agreement', async (t) => {
  const { dir } = fixture(t)
  const probe = "import { Count } from './node_modules/linked/api.ts'; console.log(await new Count().up())"
  const trial = await tryBoth(dir, 'main', probe)
  assert.equal(trial.before.out, trial.after.out)
  assert.equal(trial.verdict, 'no evidence')
  assert.match(trial.why, /lib\/api\.ts/)
})

test('A probe that fails, says nothing or changes its answer provides no evidence', () => {
  const run = (out: string, code = 0): Run => ({ code, out, err: '', leaked: '' })
  const crash = { ...run('', 1), err: '  triggerUncaughtException(\n\nTypeError [CODE]: bad call\n' }
  const failed = { ref: 'main', base: 'abc', probe: '', before: crash, after: crash, notes: [] }
  assert.match(describe({ ...failed, ...judge([crash, crash], [crash, crash]) }), /TypeError \[CODE\]: bad call/)
  const verdict = (b: Run[], a: Run[]) => judge(b, a).verdict
  assert.equal(verdict([run('1'), run('1')], [run('1'), run('1')]), 'same')
  assert.equal(verdict([run('1'), run('1')], [run('2'), run('2')]), 'different')
  assert.equal(verdict([run('', 1), run('', 1)], [run('', 1), run('', 1)]), 'no evidence')
  assert.equal(verdict([run(''), run('')], [run(''), run('')]), 'no evidence')
  assert.equal(verdict([run('1'), run('2')], [run('1'), run('1')]), 'no evidence')
  assert.equal(verdict([run('', 1), run('', 1)], [run('1'), run('1')]), 'one side failed')
})

test('An added line does not make its unchanged neighbours look different', () => {
  assert.deepEqual(lineDiff('a\nb\nc\n', 'a\nnew\nb\nc\n'), ['+ new'])
  assert.deepEqual(lineDiff('a\nb\n', 'a\nB\n'), ['- b', '+ B'])
})
