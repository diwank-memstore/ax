import test from 'node:test'
import assert from 'node:assert/strict'
import { replay } from '../src/replay.ts'
import { classify, statusOf } from '../src/rules.ts'
import type { Sample } from '../src/model.ts'

test('Returns, thrown messages and argument mutations are observable', () => {
  const calls = [[[]], [null], ['']]
  const r = replay(
    {
      'lib.ts':
        "export function f(a:any){if(a===null)throw new RangeError('bad');if(a==='')return -0;a.push(1);return undefined}",
    },
    'lib.ts',
    'f',
    calls,
  )
  assert.deepEqual(
    r.map((x) => x.text),
    ['undefined · args → [[1]]', 'throws RangeError("bad")', '-0'],
  )
  assert.ok(r.every((x) => x.ok))
  assert.deepEqual(calls, [[[]], [null], ['']])
})
test('Order-dependent and unsupported executions remain inconclusive', () => {
  const unstable = replay({ 'x.ts': 'let n=0; export function f(){return ++n}' }, 'x.ts', 'f', [
    [1],
    [2],
  ])
  assert.ok(unstable.every((x) => !x.ok && x.text.includes('Unstable')))
  const promise = replay({ 'x.ts': 'export async function f(){return 1}' }, 'x.ts', 'f', [[]])
  assert.equal(promise[0].ok, false)
  const missing = replay(
    { 'x.ts': "import {x} from 'unavailable'; export function f(){return x()}" },
    'x.ts',
    'f',
    [[]],
  )
  assert.equal(missing[0].ok, false)
})
test('Both outcomes must be comparable before a change can be counted', () => {
  const good = { ok: true, text: 'A' },
    bad = { ok: false, text: 'A' }
  assert.equal(classify(good, bad), 'inconclusive')
  assert.equal(classify(bad, good), 'inconclusive')
  assert.equal(classify(good, good), 'same')
  assert.equal(classify(good, { ...good, text: 'B' }), 'different')
})
test('An empty comparison has a different status from a sampled match', () => {
  const sample = (result: Sample['result']) => ({ result }) as Sample
  assert.equal(statusOf([]), 'unknown')
  assert.equal(statusOf([sample('inconclusive')]), 'unknown')
  assert.equal(statusOf([sample('same')]), 'no difference found')
  assert.equal(statusOf([sample('same'), sample('different')]), 'changed')
})
