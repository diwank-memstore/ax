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

test('A change after 200,000 characters is compared and shown', async (t) => {
  const { dir } = fixture(t)
  const probe = `import { Count } from './lib/api.ts'
    console.log('x'.repeat(200_000) + process.cwd(), await new Count().up())`
  const trial = await tryBoth(dir, 'main', probe)
  assert.equal(trial.verdict, 'different')
  assert.equal(trial.before.out.slice(200_000), '<repo> 1\n')
  assert.equal(trial.after.out.slice(200_000), '<repo> 2\n')
  const summary = describe(trial, 'same')
  assert.match(summary, /- "1\\n"\n  \+ "2\\n"\nSURPRISE/)
  assert.ok(summary.length < 1000)
})

test('Matching long output preserves split UTF-8 characters and normalizes paths', async (t) => {
  const { dir } = fixture(t)
  const probe = `process.stdout.write('x'.repeat(200_000))
    process.stdout.write(Buffer.from([0xe2]))
    await new Promise(resolve => setTimeout(resolve, 20))
    process.stdout.write(Buffer.from([0x82, 0xac]))
    console.log(process.cwd())`
  const trial = await tryBoth(dir, 'main', probe)
  assert.equal(trial.verdict, 'same')
  assert.equal(trial.before.out.slice(200_000), '€<repo>\n')
})

test('Incomplete stdout on any run cannot establish agreement', async (t) => {
  const { dir } = fixture(t)
  const probe = `import { existsSync, writeFileSync } from 'node:fs'
    const repeat = existsSync('seen')
    writeFileSync('seen', '')
    process.stdout.write('x'.repeat(repeat ? 8 * 1024 * 1024 + 1 : 200_000))`
  const trial = await tryBoth(dir, 'main', probe)
  assert.equal(trial.verdict, 'no evidence')
  assert.match(trial.why, /stdout.*8 MiB/)
  const invalid = await tryBoth(dir, 'main', 'process.stdout.write(Buffer.from([0xff]))')
  assert.equal(invalid.verdict, 'no evidence')
  assert.match(invalid.why, /UTF-8/)
})

test('Changes beyond the line limit and trailing whitespace stay visible', () => {
  const summary = (a: string, b: string) => {
    const run = (out: string) => ({ code: 0, out, err: '', leaked: '' })
    return describe({
      ref: 'main', base: 'abc', probe: '', before: run(a), after: run(b),
      verdict: 'different', why: '', notes: [],
    })
  }
  const prefix = 'ok\n'.repeat(1500)
  assert.match(summary(prefix + 'old', prefix + 'new'), /- "old"\n  \+ "new"/)
  assert.match(summary('ok', 'ok\n'), /- ""\n  \+ "\\n"/)
  assert.match(summary('ok \nx', 'ok\nx'), /- " \\nx"\n  \+ "\\nx"/)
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

test('Dependencies behind several links load, and a dangling link does not stop the probe', async (t) => {
  const { dir, git } = fixture(t)
  const store = mkdtempSync(join(tmpdir(), 'ax-try-deps-'))
  t.after(() => rmSync(store, { recursive: true, force: true }))
  mkdirSync(join(store, 'real/dep'), { recursive: true })
  writeFileSync(join(store, 'real/dep/index.js'), "module.exports = 'installed'")
  symlinkSync('real', join(store, 'hop'))
  rmSync(join(dir, 'node_modules'), { recursive: true })
  symlinkSync(join(store, 'hop'), join(dir, 'node_modules'))
  symlinkSync(join(store, 'absent'), join(dir, 'lib/node_modules'))
  const target = "import { readlinkSync } from 'node:fs'\nimport dep from 'dep'\nconsole.log(dep, readlinkSync('node_modules'))"
  const trial = await tryBoth(dir, 'main', target)
  assert.equal(trial.verdict, 'same', trial.why + trial.before.err)
  assert.match(trial.before.out, /^installed .*\/real\n$/)
  assert.match(git('status', '--porcelain'), /lib\/node_modules/)
})
