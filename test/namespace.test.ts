import test from 'node:test'
import assert from 'node:assert/strict'
import { mine } from '../src/inputs.ts'
import { bindsTo } from '../src/diff.ts'

test('Namespace calls belong to the imported module, even without a known namesake', () => {
  const examples = mine(
    {
      'src/math.test.ts': [
        "import * as api from './math.js'",
        "import * as sibling from './other'",
        "import * as external from 'some-package'",
        'api.count(7)',
        'sibling.count(9)',
        'external.count(11)',
      ].join('\n'),
    },
    ['count'],
  ).count
  for (const ambiguous of [false, true]) {
    const calls = examples.filter((s) => !s.receiver && bindsTo(s, 'src/math.ts', ambiguous))
    assert.deepEqual(
      calls.map((s) => [s.args, s.line, s.imported]),
      [[[7], 4, './math.js']],
    )
  }
})

test('Shadowed namespaces do not supply inputs and ordinary receivers stay distinct', () => {
  const examples = mine(
    {
      'src/math.test.ts': [
        "import * as api from './math.ts'",
        "import is, { assert as isAssert } from './is.ts'",
        'function nested(api: any) { api.count(1) }',
        '{ const api = fake; api.count(2) }',
        'api.count(3)',
        'is.count(4)',
        'isAssert.count(5)',
      ].join('\n'),
    },
    ['count'],
  ).count
  assert.deepEqual(
    examples.map((s) => [s.args[0], s.receiver, s.imported]),
    [
      [3, undefined, './math.ts'],
      [4, 'is', undefined],
      [5, 'isAssert', undefined],
    ],
  )
})
