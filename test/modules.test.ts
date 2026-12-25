import assert from 'node:assert/strict'
import test from 'node:test'
import { replay } from '../src/replay.ts'

const run = (files: string | Record<string, string>, inputs: unknown[][] = [[1]]) =>
  replay(typeof files === 'string' ? { 'api.ts': files } : files, 'api.ts', 'f', inputs)
const pure = '\nexport const f = (n: number) => n + 1'

test('An import that only a neighbor uses leaves a function comparable', () => {
  for (const source of [
    "import { readFileSync } from 'node:fs'\nexport const g = () => readFileSync('a')",
    "import * as moment from 'moment'\nexport const g = () => moment()",
    "import React from 'react'\nexport const g = () => React.useState(0)",
    'export const g = () => import.meta.url',
  ])
    assert.deepEqual(run(source + pure), [{ ok: true, text: '2' }], source)

  const barrel = "export { z } from 'zod'\nexport const one = 1"
  const jsx = 'export const View = () => <p>hi</p>'
  const files = { 'barrel.ts': barrel, 'view.tsx': jsx }
  const source = "import { one, z } from './barrel.ts'\nimport { View } from './view.tsx'\n"
  assert.deepEqual(
    run({ ...files, 'api.ts': source + 'export const g = () => [z, View]\nexport const f = () => one' }),
    [{ ok: true, text: '1' }],
  )
})

test('Any use of a module that jibe does not run makes the call inconclusive', () => {
  // Each of these could otherwise return or throw something that looks like a real answer.
  const uses = {
    "import { existsSync } from 'node:fs'": 'try { return existsSync("a") } catch { return false }',
    "import { isCI } from 'std-env'": 'return isCI ? 1 : 2',
    "import { z } from 'zod'": 'return typeof z',
    "import debug from 'debug'": 'return debug ? 1 : 2',
    "import * as all from 'zod'": 'return Object.keys(all).length',
    "import * as moment from 'moment'": 'return moment(1)',
    "import * as Client from 'client'": 'return new Client()',
    "import assert = require('node:assert')": 'assert(1); return 1',
    "import { styleText } from 'node:util'": 'return styleText("red", "a")',
  }
  for (const [head, body] of Object.entries(uses)) {
    const [row] = run(head + '\nexport function f() { ' + body + ' }')
    assert.equal(row.ok, false, head + ' gave ' + row.text)
    assert.match(row.text, /^Uses .*, which jibe does not run$/, head)
  }
  const [row] = run("import { existsSync } from 'node:fs'\nexport const f = () => existsSync('a')")
  assert.equal(row.text, 'Uses existsSync from node:fs, which jibe does not run')
})

test('A missing module that could change its neighbors still rules out the file', () => {
  const setup = "import { list } from '../list.ts'\nlist.push(1)\nexport const setup = () => 1"
  const reads = "import { list } from './list.ts'\nexport const f = () => list.length"
  const list = 'export const list: number[] = []'
  const aliases: Record<string, Record<string, string>> = {
    // Loading the file behind the alias would have added to the list.
    'utils/setup': { 'utils/setup.ts': setup },
    '@utils/setup': { 'src/utils/setup.ts': setup },
    '@/setup': {},
    '#setup': {},
    './setup.vue': {},
  }
  for (const [name, files] of Object.entries(aliases)) {
    const api = `import { setup } from '${name}'\nexport const g = () => setup()\n` + reads
    const [row] = run({ ...files, 'list.ts': list, 'api.ts': api })
    assert.equal(row.ok, false, name + ' gave ' + row.text)
    assert.ok(row.text.includes('unresolved import ' + name), row.text)
  }
  for (const source of [
    "import 'polyfill'" + pure,
    "let has = true\ntry { require('fsevents') } catch { has = false }\nexport const f = () => has",
    "import { createDebug } from 'debug'\nconst log = createDebug('x')" + pure,
    "export * from 'zod'" + pure,
  ])
    assert.equal(run(source)[0].ok, false, source)
})

test('Parts of Node that give the same answer everywhere run for real', () => {
  const [row] = run(`import path, { join, parse, posix } from 'node:path'
    import * as all from 'path'
    import { inspect } from 'node:util'
    import { createHash } from 'node:crypto'
    import { fileURLToPath, URL as Url } from 'node:url'
    import { AsyncLocalStorage } from 'node:async_hooks'
    const store = new AsyncLocalStorage<number>()
    class Custom { [inspect.custom]() { return 'custom' } }
    export const f = (n: number) => [
      path.join('a', '..', 'b'), all.basename('/a/b.ts', '.ts'), posix.join('q', 'r'), parse('/a/b.c').ext,
      parse('a') instanceof Object, inspect(new Custom()), fileURLToPath('file:///a'), Url === URL,
      createHash('sha256').update('a').digest('hex').slice(0, 8), store.run(n, () => store.getStore()),
    ]`)
  assert.deepEqual(row, {
    ok: true,
    text: '["b", "b", "q/r", ".c", true, "custom", "/a", true, "ca978112", 1]',
  })
})

test('Errors and objects from Node look the same to the code as they do in Node', () => {
  const [row] = run(`import { createHash } from 'node:crypto'
    import { join } from 'node:path'
    const kind = (run: () => unknown) => {
      try { run() } catch (e) {
        return [e instanceof TypeError, e instanceof RangeError, e instanceof Error]
      }
    }
    export const f = () => [
      kind(() => join(5 as never)), kind(() => new URL('bad')), kind(() => Buffer.from(5 as never)),
      kind(() => createHash('md5').update(5 as never)), new URL('http://a').constructor === URL,
    ]`)
  const typeError = '[true, false, true]'
  assert.deepEqual(row, { ok: true, text: '[' + Array(4).fill(typeError).join(', ') + ', true]' })
})

test('A path that depends on the current folder is inconclusive', () => {
  const rows = run(
    `import { resolve } from 'node:path'
    export const f = (p: string) => { try { return resolve(p) } catch { return 'none' } }`,
    [['/a/../b'], ['b']],
  )
  assert.deepEqual(rows, [
    { ok: true, text: '"/b"' },
    { ok: false, text: 'Depends on the working directory' },
  ])
})
