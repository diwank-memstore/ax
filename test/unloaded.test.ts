import test from 'node:test'
import assert from 'node:assert/strict'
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
    const said = text.out.match(/^No test that ran .*/m)?.[0] ?? ''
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
