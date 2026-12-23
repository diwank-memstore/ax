import assert from 'node:assert/strict'
import test from 'node:test'
import { nearestTests } from '../src/navigation.ts'
import { requiredTests } from '../src/review.ts'

test('Required tests follow imports and file paths to the nearest test', () => {
  const files = {
    'src/deep.ts': 'export const deep = 1',
    'src/mid.ts': "import { deep } from './deep.js'",
    'src/worker.cjs': 'process.send(1)',
    'src/host.ts': "fork(join(import.meta.dirname, 'worker.cjs'))",
    'src/alone.ts': 'export const alone = 1',
    'test/mid.test.ts': "import '../src/mid.ts'",
    'test/host.test.ts': "import '../src/host.ts'",
    'test/far.test.ts': "import './helper.ts'",
    'test/helper.ts': "import '../src/mid.ts'",
  }
  const near = (...changed: string[]) => {
    const { why, unreached } = nearestTests({ before: files, after: files }, changed)
    return { tests: [...why.keys()], unreached }
  }
  assert.deepEqual(near('src/deep.ts'), { tests: ['test/mid.test.ts'], unreached: [] })
  assert.deepEqual(near('src/worker.cjs'), { tests: ['test/host.test.ts'], unreached: [] })
  assert.deepEqual(near('src/alone.ts'), { tests: [], unreached: ['src/alone.ts'] })
  const { 'test/mid.test.ts': _, ...without } = files
  const deleted = nearestTests({ before: files, after: without }, ['src/deep.ts'])
  assert.deepEqual([...deleted.why.keys()], ['test/far.test.ts'])
})

test('A new test adds to the baseline tests and never replaces one', () => {
  const before = {
    'fee.ts': 'export const fee = () => 5',
    'cart.ts': "import { fee } from './fee.ts'",
    'cart.test.ts': "import './cart.ts'; check(1)",
    'other.test.ts': '',
    'alone.ts': '',
  }
  const plan = (after: Record<string, string>, base: Record<string, string> = before) => {
    const files = [...new Set([...Object.keys(base), ...Object.keys(after)])].filter(
      (f) => (base as any)[f] !== after[f],
    )
    const { reasons, ...rest } = requiredTests({ before: base, after, files } as any)
    return { tests: [...reasons.keys()], unreached: rest.unreached, deleted: rest.deleted }
  }
  const fee = { ...before, 'fee.ts': 'export const fee = () => 6' }
  assert.deepEqual(plan(fee).tests, ['cart.test.ts'])
  // A closer test, in one step or through a new helper.
  assert.deepEqual(plan({ ...fee, 'fee.test.ts': "import './fee.ts'" }).tests, [
    'cart.test.ts',
    'fee.test.ts',
  ])
  // No earlier test reached the file, so every test was a possible witness.
  const alone = { ...before, 'alone.ts': '1' }
  assert.deepEqual(plan(alone), {
    tests: ['cart.test.ts', 'other.test.ts'],
    unreached: ['alone.ts'],
    deleted: [],
  })
  assert.deepEqual(plan({ ...alone, 'alone.test.ts': "import './alone.ts'" }), {
    tests: ['cart.test.ts', 'other.test.ts', 'alone.test.ts'],
    unreached: [],
    deleted: [],
  })
  // Deleting a test is reported. Moving one is not a deletion, and a different
  // test with the same name is not a move.
  const { 'cart.test.ts': _, ...gone } = fee
  assert.deepEqual(plan(gone).deleted, ['cart.test.ts'])
  assert.deepEqual(plan({ ...gone, 'test/basket.test.ts': "import '../cart.ts'; check(1)" }).deleted, [])
  assert.deepEqual(plan({ ...gone, 'test/cart.test.ts': "import '../cart.ts'; check(2)" }).deleted, [
    'cart.test.ts',
  ])
})
