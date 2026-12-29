import test from 'node:test'
import assert from 'node:assert/strict'
import { rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { price, repo, shop } from './repo.ts'

const nodeTest = (body: string, imports = '') => `import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
${imports}
test('runs', async () => { ${body} })
`

test('Passing tests name the changed files that they never touched', async (t) => {
  const { put, commit, jibe } = repo(t, {
    ...shop,
    'worker/timer.py': 'def due(now, at): return now >= at\n',
    'src/alone.ts': 'export const alone = 1\n',
  })
  const run = async (...args: string[]) => {
    const [text, json] = await Promise.all([jibe(['test', 'HEAD', ...args]), jibe(['test', 'HEAD', ...args, '--json'])])
    // Another program could still cover the file, so this never fails a passing run.
    assert.equal(text.code, 0, text.out + text.err)
    const { unloaded } = JSON.parse(json.out)
    assert(Array.isArray(unloaded), 'the JSON lists them too')
    const said = text.out.match(/^jibe didn't see any test use .*/m)?.[0] ?? ''
    assert.equal(!!said, unloaded.length > 0, text.out)
    for (const file of unloaded) assert(said.includes(file), said)
    return unloaded
  }
  assert.deepEqual(await run(), [], 'nothing changed')
  put('worker/timer.py', 'def due(now, at): return now > at\n')
  assert.deepEqual(await run(), ['worker/timer.py'])
  put('src/price.ts', price(2))
  assert.deepEqual(await run(), ['worker/timer.py'], 'the test imports price.ts')
  put('src/alone.ts', 'export const alone = 2\n')
  assert.deepEqual(await run(), ['src/alone.ts', 'worker/timer.py'])
  commit({ 'test/other.test.ts': nodeTest('') })
  put('src/price.ts', price(3))
  assert.deepEqual(await run('test/other.test.ts'), ['src/price.ts'], 'only the tests that ran count')
  assert.deepEqual(await run(), [])
  commit({})
  // Prose, tests and settings for other tools have no behavior to cover here.
  put('README.md', 'New prices\n')
  put('.gitignore', 'tmp\n')
  put('test/other.test.ts', nodeTest('') + '// note\n')
  assert.deepEqual(await run(), [])
})

test('A file counts as touched when a test loads it late or hands it to another program', async (t) => {
  const { put, jibe } = repo(t, {
    'package.json': '{"type":"module"}\n',
    'src/late.ts': 'export const late = 1\n',
    'bin/run': "import { deep } from '../src/deep.ts'\nconsole.log(deep)\n",
    'src/worker.mjs': "import './job.mjs'\n",
    'src/job.mjs': 'console.log(1)\n',
    'src/deep.ts': 'export const deep = 1\n',
    'data/fees.csv': '4,0\n',
    'test/all.test.ts': nodeTest(`
  await import('../src/' + ['la', 'te'].join('') + '.ts')
  execFileSync(process.execPath, [join(import.meta.dirname, '../bin/run')])
  execFileSync(process.execPath, ['src/worker.mjs'])
  readFileSync(join(import.meta.dirname, '../data', 'fees.csv'))`),
  })
  put('src/late.ts', 'export const late = 2\n')
  put('src/deep.ts', 'export const deep = 2\n')
  put('src/job.mjs', 'console.log(2)\n')
  put('data/fees.csv', '4,5\n')
  const { code, out } = await jibe(['test', 'HEAD', '--json'])
  assert.equal(code, 0, out)
  assert.deepEqual(JSON.parse(out).unloaded, [])
})

const unloaded = async ({ jibe }: ReturnType<typeof repo>, exit = 0) => {
  const { code, out, err } = await jibe(['test', 'HEAD', '--json'])
  assert.equal(code, exit, out + err)
  return JSON.parse(out).unloaded
}
const module = { 'package.json': '{"type":"module"}\n' }

test('Looking for untouched files never changes the result of the tests', async (t) => {
  // A path can be a file in one version and a folder or a circular link in the other.
  const late = nodeTest("if (existsSync('lib/x.mjs')) await import('./lib/x.mjs')").replace('readFileSync', 'existsSync')
  const swap = repo(t, { ...module, 'ok.test.mjs': late, lib: '1' })
  swap.git('rm', '-q', 'lib')
  swap.put('lib/x.mjs', '1')
  const loop = repo(t, { ...module, 'ok.test.mjs': late, 'lib/x.mjs': '1' })
  loop.git('rm', '-rq', 'lib')
  symlinkSync('lib', join(loop.cwd, 'lib'))
  // A test can also leave behind a file that is too large or that nobody can read.
  const odd = repo(t, {
    ...module,
    'app.mjs': '1',
    disk: '',
    'ok.test.mjs': nodeTest("chmodSync('app.mjs', 0); truncateSync('./disk', 2 ** 29)", "import './app.mjs'\nimport { chmodSync, truncateSync } from 'node:fs'"),
  })
  assert.deepEqual(await Promise.all([unloaded(swap), unloaded(loop), unloaded(odd)]), [['lib'], ['lib'], []])
})

test('Only paths in the repository, from the version that ran, count as touched', async (t) => {
  const outside = repo(t, { 'x.mjs': '// "worker.py"' })
  const escape = repo(t, { ...module, 'ok.test.mjs': nodeTest("if (existsSync('lib/x.mjs')) await import('./lib/x.mjs')").replace('readFileSync', 'existsSync') })
  symlinkSync(outside.cwd, join(escape.cwd, 'lib'))
  escape.put('worker.py', 'pass')

  const names = repo(t, { ...module, 'a/worker.py': 'pass', 'lib/api.mjs': '1', 'lib/ok.test.mjs': nodeTest("readFileSync('a/worker.py')", "import './api.mjs'") })
  for (const file of ['b/worker.py', 'ker.py', 'api.mjs', 'bin/test', 'runs']) names.put(file, '1')

  const flag = (on: boolean) => `export const on = ${on}\n`
  const versions = repo(t, { ...module, 'flag.mjs': flag(true), 'app.mjs': '1', 'ok.test.mjs': nodeTest("if (on) await import('./app.mjs')", "import { on } from './flag.mjs'") })
  versions.put('flag.mjs', flag(false))
  versions.put('app.mjs', "import './unused.mjs'")
  versions.put('unused.mjs', '1')

  // Reading a document doesn't touch everything that it describes.
  const prose = repo(t, { ...module, 'README.md': 'See `src/alone.ts`\n', 'src/alone.ts': '1', 'ok.test.mjs': nodeTest("readFileSync('README.md')") })
  prose.put('src/alone.ts', '2')

  assert.deepEqual(await Promise.all([escape, names, versions, prose].map((r) => unloaded(r))), [
    ['worker.py'],
    ['api.mjs', 'b/worker.py', 'bin/test', 'ker.py', 'runs'],
    ['app.mjs', 'unused.mjs'],
    ['src/alone.ts'],
  ])
})

test('Unusual names, links and commands do not cause a false alarm', async (t) => {
  const files = {
    'my job.mjs': '1',
    'bin/run': "import '../src/deep.mjs'",
    'src/deep.mjs': '1',
    'src/job.mjs': '1',
    'src/[id].mjs': '1',
    'line\nbreak.mjs': '1',
    'real.mjs': '1',
    'worker/due.py': '1',
    'worker/late.py': '1',
  }
  const r = repo(t, {
    ...module,
    ...files,
    'one.mjs': '1',
    'two.mjs': '1',
    'test/all.test.mjs': nodeTest(`
  const node = (...args) => execFileSync(process.execPath, args)
  node('my job.mjs'); node('bin/run'); node(join('src', 'job.mjs')); node('./alias.mjs')
  readFileSync('src/[id].mjs')
  await import('../line%0Abreak.mjs')
  await import('../' + ['link', 'mjs'].join('.'))
  const it = 'cat worker/due.py', dir = 'worker' // it's here
  execFileSync('sh', ['-c', it]); execFileSync('cat', [\`\${dir}/late.py\`])`),
  })
  symlinkSync('real.mjs', join(r.cwd, 'alias.mjs'))
  symlinkSync('one.mjs', join(r.cwd, 'link.mjs'))
  r.commit({})
  rmSync(join(r.cwd, 'link.mjs'))
  symlinkSync('two.mjs', join(r.cwd, 'link.mjs'))
  for (const file of Object.keys(files)) r.put(file, files[file as keyof typeof files] + '\n')
  assert.deepEqual(await unloaded(r), [])
})

test('A long list says where to find the rest, even if only the old tests ran', async (t) => {
  const r = repo(t, { ...module, 'ok.test.mjs': nodeTest('') })
  for (let i = 1; i <= 9; i++) r.put(i + '.py', 'pass')
  assert.match((await r.jibe(['test', 'HEAD'])).out, /test use 1\.py, .*8\.py and 1 more \(use --json to see them all\)/)
  rmSync(join(r.cwd, 'ok.test.mjs'))
  const { code, out } = await r.jibe(['test', 'HEAD'])
  assert.equal(code, 3)
  assert.match(out, /didn't see any test use 1\.py/)
})
