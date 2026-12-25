import test from 'node:test'
import assert from 'node:assert/strict'
import { affected } from '../src/index.ts'

function compare(before: string, after: string) {
  return affected({ 'api.ts': before }, { 'api.ts': after }, ['api.ts'])
}

test('A local value export list exposes its function independently of declaration order', () => {
  const source = 'export { f }; function f(){return 1}'
  const { targets, unresolved } = compare(source, source.replace('1', '2'))
  assert.deepEqual(
    targets.map((t) => [t.entry.name, t.both]),
    [['f', true]],
  )
  assert.deepEqual(unresolved, [])

  const local = 'const f = () => 1'
  const added = compare(local + '; export type { f }', local + '; export { f }')
  assert.deepEqual(
    added.targets.map((t) => [t.entry.name, t.both, t.added]),
    [['f', false, true]],
  )
})

test('Object shorthand refers to its value, including imports, without capturing shadowed names', () => {
  const base = {
    'config.ts': 'export const limit = 1',
    'api.ts': `import {limit} from './config'
      const opts = { limit }
      export function get() { return opts.limit }
      export function other(limit: number) { return { limit } }`,
  }
  const head = { ...base, 'config.ts': 'export const limit = 2' }
  const changes = affected(base, head, ['config.ts'])
  assert.deepEqual(
    changes.targets.map((t) => t.path),
    [['api.ts#get', 'api.ts#opts', 'config.ts#limit']],
  )
  assert.deepEqual(changes.unresolved, [])
})

test('A reachable sibling cannot mask a changed class, enum or unreachable declaration', () => {
  const source = `export class Box { value = 1 }
    export enum Color { Red = 1 }
    const orphan = 1
    export const other = () => 1`
  const changes = compare(source, source.replaceAll('1', '2'))
  assert.deepEqual(
    changes.targets.map((t) => t.entry.name),
    ['other'],
  )
  assert.deepEqual(changes.unresolved, ['api.ts#Box', 'api.ts#Color', 'api.ts#orphan'])
})

test('Class and enum changes reach consumers even if they share the same exported caller', () => {
  const source = `class Box { value = 1 }
    enum Color { Red = 1 }
    export const read = () => new Box().value + Color.Red`
  const changes = compare(source, source.replaceAll('1', '2'))
  assert.deepEqual(
    changes.targets.map((t) => t.entry.name),
    ['read'],
  )
  assert.deepEqual(changes.unresolved, [])
})

test('Numbers come from the changed declarations an export uses, one revision at a time', () => {
  const source = `const LIMIT = 50
    const same = 900
    export const other = () => 800
    const extra = (n: number) => n + 33
    const fee = (n: 7 | 8) => (n > LIMIT ? 0 : same)
    export const total = (n: number) => fee(n)`
  const edited = source
    .replace('50', '70')
    .replace('800', '801')
    .replace('33', '34')
    .replace('=> fee(n)', '=> fee(n) + extra(n)')
  const total = compare(source, edited).targets.find((t) => t.entry.name === 'total')!
  // Only the candidate calls extra, so its 33 can't join the baseline's numbers.
  assert.deepEqual(total.numbers, {
    before: [{ value: 50, file: 'api.ts', line: 1, likely: true }],
    after: [
      { value: 70, file: 'api.ts', line: 1, likely: true },
      { value: 34, file: 'api.ts', line: 4, likely: false },
    ],
  })
})

test('Numbers that decide a branch come before the rest', () => {
  const source = `export function f(n: number) {
    const out = [3, 1_000, n * 2]
    if (n - 4 >= -20) return out[1]
    switch (n) { case 0x10: return 3 }
  }`
  const { targets } = compare(source, source.replace('out[1]', 'out[2]'))
  assert.deepEqual(
    targets[0].numbers.before.map((n) => [n.value, n.line]),
    [[-20, 3], [16, 4], [3, 2], [1000, 2], [2, 2], [4, 3], [1, 3]],
  )
})
