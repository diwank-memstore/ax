import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { describe, judge, lineDiff, tryBoth, type Run } from '../src/try.ts'

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'jibe-try-test-'))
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
  const id = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgSign=false']
  const commit = (message: string) => {
    git('add', '-A')
    git(...id, 'commit', '-qm', message)
  }
  commit('base')
  put('lib/api.ts', 'export class Count { constructor(private n = 0) {} async up() { return (this.n += 2) } }')
  return { dir, git, put, commit }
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

test('A probe in the repository keeps its imports, and one that never ends says so', async (t) => {
  const { dir, put } = fixture(t)
  const probe = `import { Count } from '../lib/api.ts'
    console.log(process.cwd(), await new Count().up())`
  put('probes/up.ts', probe)
  const trial = await tryBoth(dir, 'main', probe, join(dir, 'probes/up.ts'))
  assert.deepEqual([trial.before.out, trial.after.out], ['<repo> 1\n', '<repo> 2\n'])
  const after: Run = { code: null, out: '', err: '', leaked: '', late: true }
  const stuck = describe({ ...trial, verdict: 'one side failed', after })
  assert.match(stuck, /before  <repo> 1\n  after  Still running after 20 seconds, so jibe stopped it/)
})

test('A change that Node would shorten when printing is still a difference', async (t) => {
  const { dir, put, commit } = fixture(t)
  const source = (last: number) => `import { inspect } from 'node:util'
    const list = [...Array(150).fill(0), ${last}]
    export const nested = () => ({ a: { b: { c: { d: { value: ${last} } } } } })
    export const long = () => list
    export const text = () => ['x'.repeat(20_000) + ${last}]
    export const bytes = () => Buffer.from(list)
    export const own = () => inspect(nested())`
  put('lib/deep.ts', source(1))
  commit('before')
  put('lib/deep.ts', source(2))
  const compare = (print: string) =>
    tryBoth(dir, 'main', "import * as deep from './lib/deep.ts'\n" + print)
  for (const name of ['nested', 'long', 'text', 'bytes'])
    assert.equal((await compare(`console.log(deep.${name}())`)).verdict, 'different', name)
  const trial = await compare("import c from 'node:console'; c.log(deep.nested())")
  assert.match(describe(trial, 'same'), /value: 1.*\n.*value: 2.*\nSURPRISE/)
  // Text that the code shortens itself is what its callers get, so leave it alone.
  assert.equal((await compare('console.log(deep.own())')).verdict, 'same')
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
  const store = mkdtempSync(join(tmpdir(), 'jibe-try-deps-'))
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

test('Both sides use the checkout dependencies when the base tracks a node_modules link', async (t) => {
  const { dir, git, commit } = fixture(t)
  const store = mkdtempSync(join(tmpdir(), 'jibe-try-deps-'))
  t.after(() => rmSync(store, { recursive: true, force: true }))
  for (const name of ['old', 'new']) {
    mkdirSync(join(store, name, 'dep'), { recursive: true })
    writeFileSync(join(store, name, 'dep/index.js'), `module.exports = '${name}'`)
  }
  const link = (name: string) => {
    rmSync(join(dir, 'node_modules'), { recursive: true })
    // A relative link dangles in a copy, so keeping the one from Git also fails.
    symlinkSync(join('..', basename(store), name), join(dir, 'node_modules'))
  }
  // Setup errors name a random directory. Compare the code, which repeats.
  const seen = () =>
    tryBoth(dir, 'main', "import dep from 'dep'; console.log(dep)").then(
      (trial) => [trial.verdict, trial.before.out, trial.after.out],
      (e) => [e.code],
    )
  link('old')
  commit('track the link')
  assert.match(git('ls-files', '-s', 'node_modules'), /^120000 /)
  assert.deepEqual(await seen(), ['same', 'old\n', 'old\n'])
  link('new')
  assert.deepEqual(await seen(), ['same', 'new\n', 'new\n'])
  assert.equal(readFileSync(join(store, 'old/dep/index.js'), 'utf8'), "module.exports = 'old'")
})

test('A dependency link never replaces a tracked directory or anything behind a linked parent', async (t) => {
  const { dir, git, put, commit } = fixture(t)
  const store = mkdtempSync(join(tmpdir(), 'jibe-try-deps-'))
  t.after(() => rmSync(store, { recursive: true, force: true }))
  symlinkSync('outside', join(store, 'node_modules'))
  symlinkSync(store, join(dir, 'pkg'))
  put('vendor/node_modules/dep/index.js', '')
  git('add', '-f', 'vendor')
  commit('track a linked parent and a vendored directory')
  const probe = "console.log('ran')"

  rmSync(join(dir, 'pkg'))
  mkdirSync(join(dir, 'pkg'))
  symlinkSync(store, join(dir, 'pkg/node_modules'))
  await assert.rejects(tryBoth(dir, 'main', probe), /Linked dependency directory: pkg\/node_modules/)
  assert.equal(readlinkSync(join(store, 'node_modules')), 'outside')

  rmSync(join(dir, 'pkg'), { recursive: true })
  rmSync(join(dir, 'vendor/node_modules'), { recursive: true })
  symlinkSync(store, join(dir, 'vendor/node_modules'))
  await assert.rejects(tryBoth(dir, 'main', probe), { code: 'EEXIST' })
})
