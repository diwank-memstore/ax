import assert from 'node:assert/strict'
import test from 'node:test'
import { replay } from '../src/replay.ts'
import { plan } from '../src/rules.ts'

function run(source: string, inputs: unknown[][] = [[]]) {
  return replay({ 'api.ts': source }, 'api.ts', 'f', inputs)
}

test('Caught URL parsing and plain structured clones agree with Node', () => {
  const source = `export function f(s: string) {
    try {
      const o = structuredClone({parts: [new URL(s).host]})
      return o instanceof Object && o.parts instanceof Array ? o : 'foreign realm'
    } catch { return 'invalid' }
  }`
  const url = 'https://example.com:8123/a'
  const args = [[url], ['bogus']]
  assert.deepEqual(run(source, args), [
    { ok: true, text: '{"parts": ["example.com:8123"]}' },
    { ok: true, text: '"invalid"' },
  ])
  assert.deepEqual(run(source.replace('.host', '.hostname'), args)[0], {
    ok: true,
    text: '{"parts": ["example.com"]}',
  })
})

test('Only in-call structured clones preserve sharing across repeated object references', () => {
  const item = [5]
  const rows = run(
    `export function f(xs: unknown[]) {
    const obj = { x: 1 }
    const clone = structuredClone([obj, obj])
    return [new Set(xs).size, clone[0] === clone[1], Buffer.isBuffer(xs)]
  }`,
    [[[item, item]]],
  )
  assert.deepEqual(rows, [{ ok: true, text: '[2, true, false]' }])
})

test('Catching an unsupported global or import cannot make a fallback comparable', () => {
  const rows = run(
    `export function f(x:number) {
    try {
      if (x === 1) return process.cwd()
      if (x === 2) return require('missing').value
      return x
    } catch { return -1 }
  }`,
    [[0], [1], [2], [3]],
  )
  assert.deepEqual(
    rows.map((r) => r.ok),
    [true, false, false, true],
  )
  assert.match(rows[1].text, /process/)
  assert.match(rows[2].text, /missing/)
})

test('One generated timeout preserves literal witnesses and discards its partial state', () => {
  const seed = { file: 'api.test.ts', line: 1, kind: 'test' as const, args: [1] }
  const inputs = plan([seed, { ...seed, args: [3] }], []).map((row) => row.args)
  const source = `let dirty = false
    export function f(n:number) {
      if (n === 0) { dirty = true; while (true) {} }
      return dirty ? null : n + 1
    }`
  const before = run(source, inputs)
  const after = run(source.replace('n + 1', 'n + 2'), inputs)
  for (const rows of [before, after]) {
    assert.equal(rows.filter((r) => !r.ok).length, 1)
    assert.match(rows[inputs.findIndex(([v]) => v === 0)].text, /timed out/)
    assert.ok(rows.every((r) => r.text !== 'null'))
  }
  assert.deepEqual(
    before.slice(0, 2).map((r) => r.text),
    ['2', '4'],
  )
  assert.deepEqual(
    after.slice(0, 2).map((r) => r.text),
    ['3', '5'],
  )
})

test('A call that was waiting for the processor gets another try, and a slow one does not', () => {
  // Sleeping takes no processor time, like a call on a busy computer.
  const nap = 'const nap = (ms:number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);'
  const text = (body: string, inputs: unknown[][]) => run(nap + body, inputs).map((r) => r.text)
  const waits = 'export function f(n:number) { if (n === 2) nap(300); return n + 1 }'
  assert.deepEqual(text(waits, [[1], [2], [3]]), ['2', '3', '4'])
  const [quick, never] = text(waits.replace('300', '30_000'), [[1], [2]])
  assert.equal(quick, '2')
  assert.equal(never, 'The call timed out after 1000 ms')
  const order = 'let seen = 0; export function f(n:number) { if (n === 2) nap(300); return seen++ }'
  assert.equal(text(order, [[1], [2]])[1], 'Unstable across runs')
})

test('Wall time and randomness remain inconclusive even when two observations agree', () => {
  const rows = run(
    `export function f(n:number) {
    if(n===0) return Math.floor(Date.now()/86400000)
    if(n===1) return new Date().getUTCFullYear()
    if(n===2) return Date().slice(0,3)
    if(n===3) return Math.random() >= 0
    return new Date(0).getTime()
  }`,
    [[0], [1], [2], [3], [4]],
  )
  assert.deepEqual(
    rows.map((r) => r.ok),
    [false, false, false, false, true],
  )
  assert.equal(rows[4].text, '0')
  const load = run('const epoch=Date.now(); export function f(){return epoch > 0}')
  assert.equal(load[0].ok, false)
})
