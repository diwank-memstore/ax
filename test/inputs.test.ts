import { bindsTo } from '../src/diff.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mine } from '../src/inputs.ts'
import { receiverMatches, plan } from '../src/rules.ts'

test('Mine plain data calls and leave callbacks and executable fixture expressions alone', () => {
  const seeds = mine(
    {
      'api.test.ts':
        "const a=[1,2];\nf(a); f(1,x=>x); f(make()); f(undefined); f(NaN); f({reason: 'ok'})",
    },
    ['f'],
  ).f
  assert.deepEqual(JSON.parse(JSON.stringify(seeds.map((s) => s.args))), [[[1, 2]], [{ reason: 'ok' }]])
  assert.equal(seeds[0].line, 2)
})
test('An imported receiver alias must match completely', () => {
  const header = "import root, { check as rootCheck } from './api.ts'"
  assert.equal(receiverMatches('check', 'root', header), false)
  assert.equal(receiverMatches('check', 'rootCheck', header), true)
  assert.equal(receiverMatches('root', 'root', header), true)
})
test('Candidate examples cannot seed generated inputs or evict baseline calls', () => {
  const seed = { file: 'x.test.ts', line: 1, kind: 'test' as const, args: ['abc'] }
  const extra = { ...seed, args: ['new'] }
  const all = plan([seed], [seed, extra])
  const blind = plan([seed], [extra], 'blind')
  assert.deepEqual(
    all.filter((r) => r.origin !== 'candidate'),
    blind,
  )
  assert.deepEqual(
    plan([seed], [extra], 'literal').map((r) => r.args),
    [['abc']],
  )
  assert.equal(all.filter((r) => r.origin === 'candidate').length, 1)
  assert.ok(blind.some((r) => r.origin === 'generated'))
  assert.ok(!blind.some((r) => r.args.includes('new')))
  assert.equal(new Set(all.map((r) => JSON.stringify(r.args))).size, all.length)
})

test('Unchanged namesakes in other modules do not supply literal examples', () => {
  const spec = mine({ 'src/other/math.test.ts': "import { count as c } from './math'; c(1)" }, [
    'count',
  ]).count[0]
  assert.equal(bindsTo(spec, 'src/core/math.ts', true), false)
  assert.equal(bindsTo(spec, 'src/other/math.ts', true), true)
  assert.equal(bindsTo({ ...spec, imported: undefined }, 'src/other/math.ts', true), false)
})
