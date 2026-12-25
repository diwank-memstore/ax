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

const call = (...args: unknown[]) => ({ file: 'x.test.ts', line: 1, kind: 'test' as const, args })
const numeral = (value: number) => ({ value, file: 'x.ts', line: 7, likely: true })
const numbered = (rows: ReturnType<typeof plan>) => rows.filter((r) => r.kind === 'number')

test('A number from the code goes into each numeric position of a call, one at a time', () => {
  const order = (price: number, count: number) => [{ id: 'a', lines: [{ price, tags: ['x', count] }] }, '9']
  const rows = plan([call(...order(10, 2))], [], 'blind', { before: [numeral(50)], after: [] })
  assert.deepEqual(
    numbered(rows).map((r) => r.args),
    [order(50, 2), order(49, 2), order(51, 2), order(10, 50), order(10, 49), order(10, 51)],
  )
  assert.deepEqual(
    new Set(numbered(rows).map((r) => [r.origin, r.file, r.line].join(' '))),
    new Set(['generated x.ts 7']),
  )
  assert.deepEqual(rows[0].args, order(10, 2))
})

test('Numbers only the candidate has cannot displace, reorder or seed baseline inputs', () => {
  const old = [call(10), call(60)]
  const fresh = [...old, call(200)]
  const numbers = { before: [numeral(50)], after: [numeral(70), numeral(50)] }
  const all = plan(old, fresh, 'full', numbers)
  const blind = plan(old, fresh, 'blind', numbers)
  assert.deepEqual(
    all.filter((r) => r.origin !== 'candidate'),
    blind,
  )
  assert.deepEqual(blind, plan(old, [], 'full', { ...numbers, after: [] }))
  assert.deepEqual(
    numbered(blind).map((r) => r.args),
    [[50], [49], [51]],
  )
  assert.deepEqual(
    numbered(all).flatMap((r) => (r.origin === 'candidate' ? [r.args] : [])),
    [[70], [69], [71]],
  )
  assert.deepEqual(plan(old, fresh, 'literal', numbers), plan(old, fresh, 'literal'))
  // Everything tried without the numbers is still tried, in the same order.
  assert.deepEqual(
    all.filter((r) => r.kind !== 'number'),
    plan(old, fresh),
  )
  // A new call that repeats one of these inputs can't take it over.
  const repeat = plan(old, [call(50)], 'full', numbers).filter((r) => r.args[0] === 50)
  assert.deepEqual(
    repeat.map((r) => [r.origin, r.kind]),
    [['generated', 'number']],
  )
})

test('A baseline number tried in a new call counts as candidate evidence', () => {
  const numbers = { before: [numeral(50)], after: [numeral(50)] }
  const rows = numbered(plan([call('a', 10)], [call('b', 10)], 'full', numbers))
  assert.deepEqual(
    rows.map((r) => [r.origin, ...r.args]),
    [50, 49, 51].map((n) => ['generated', 'a', n]).concat([50, 49, 51].map((n) => ['candidate', 'b', n])),
  )
})

test('Numbers from the code have their own caps and share them between numbers and positions', () => {
  const forty = <T>(make: (n: number) => T) => Array.from({ length: 40 }, (_, i) => make(i * 10))
  const wide = (from: number) => forty((n) => call([from + n, from + n + 5]))
  const many = (from: number) => forty((n) => numeral(from + n))
  const numbers = { before: many(100_000), after: many(200_000) }
  const rows = plan(wide(1000), wide(5000), 'full', numbers)
  const count = (origin: string) => numbered(rows).filter((r) => r.origin === origin).length
  assert.deepEqual([count('generated'), count('candidate')], [24, 24])
  assert.deepEqual(
    rows.filter((r) => r.kind !== 'number'),
    plan(wide(1000), wide(5000)),
  )
  const long = plan([call(Array(60).fill(1))], [], 'blind', { before: many(100_000), after: [] })
  const tried = numbered(long).map((r) => JSON.stringify(r.args))
  assert.equal(tried.length, 24)
  assert.ok(tried.some((s) => s.startsWith('[[1,1,100000')), 'the first number reaches a later position')
  assert.ok(tried.some((s) => s.startsWith('[[100020')), 'a later number gets a turn')
})
