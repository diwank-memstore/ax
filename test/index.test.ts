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
