import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import type { Decide, Answer } from '../src/decisions.ts'
import { review, reviewExit, describeReview } from '../src/review.ts'

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir })
  const put = (file: string, s: string) => writeFileSync(join(dir, file), s)
  put('package.json', '{"type":"module"}')
  put('api.ts', 'export function price(x:number){\n return x+1\n}')
  git('init', '-q', '-b', 'main')
  const commit = () => {
    git('add', '.')
    const author = ['-c', 'user.name=Demo', '-c', 'user.email=demo@example.org', '-c', 'commit.gpgsign=false']
    git(...author, 'commit', '-qm', 'base')
  }
  commit()
  put('api.ts', 'export function price(x:number){\n return x+2\n}')
  put('credentials.ts', "export const token='omit-this-file'")
  put('README.md', 'omit-this-file')
  put('.env', 'omit-this-file')
  return { dir, put, commit }
}

const goal = 'Preserve the price'
const suite =
  "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport {price} from './api.ts'\n"
function stub(inputs: unknown[], tool = 'both', failTriage = false): Decide {
  return async (input, questions) => {
    inputs.push(input)
    if (inputs.length === 3 && failTriage) throw Error('service unavailable')
    const answers: Record<string, Answer> = {}
    for (const q of questions) {
      if (q.type === 'predicate')
        answers[q.name] = { type: q.type, probability: q.name === 'item_1' ? 1 : 0.5 }
      else {
        const values: Record<string, string> = { forecast: 'same', inputs: 'full', tool }
        answers[q.name] = { type: q.type, choice: values[q.name] ?? 'expected', confidence: 0.99 }
      }
    }
    return { answers, tokens: 8 }
  }
}

test('Review plans from bounded evidence without executing target code', async (t) => {
  const { dir, put } = fixture(t)
  const sentinel = join(dir, 'should-not-exist')
  put(
    'api.test.ts',
    suite + "import {writeFileSync} from 'node:fs'\nwriteFileSync(" + JSON.stringify(sentinel) + ",'wrong')",
  )
  for (let i = 0; i < 18; i++) put('other' + i + '.spec.ts', '// no tests here')
  const calls: unknown[] = []
  const r = await review(dir, 'main', goal, false, stub(calls))
  assert.equal(existsSync(sentinel), false)
  assert.deepEqual(r.evidence, {})
  assert.equal(r.locations.length, 17)
  assert.equal(r.plan.sources[0].line, 2)
  // The menu stays bounded. Every changed test is still in the plan.
  assert.equal(r.plan.tests.length, 19)
  assert.equal(r.plan.reasons['api.test.ts'], 'changed')
  assert.match(r.warnings.join(' '), /Partial navigation/)
  assert.deepEqual(r.usage, { requests: 2, tokens: 16 })
  assert.doesNotMatch(JSON.stringify(calls), /omit-this-file|credentials.ts/)
  assert.doesNotMatch(JSON.stringify(calls[0]), /return x/)
  assert.match(JSON.stringify(calls[1]), /return x\+2/)
  assert.match(describeReview(r), /plan only/)
})

test('Model labels cannot waive a real regression or hide the local witness', async (t) => {
  const { dir, put } = fixture(t)
  put('api.test.ts', suite + "test('same price',()=>assert.equal(price(4),5,'private'+'-diagnostic'))")
  const calls: unknown[] = []
  const r = await review(dir, 'main', goal, true, stub(calls))
  assert.equal(r.usage.requests, 3)
  assert.equal(r.evidence.test?.summary.regression, 1)
  assert.ok(r.evidence.diff?.summary.differences)
  assert.equal(r.findings[0].assessment, 'expected')
  assert.equal(reviewExit(r), 1)
  assert.match(describeReview(r), /regression.*same price/)
  assert.match(describeReview(r), /5 → 6/)
  assert.match(JSON.stringify(r.evidence), /private-diagnostic/)
  assert.doesNotMatch(JSON.stringify(calls[2]), /private-diagnostic|5 → 6|stderr|stdout/)
})

test('Loss of final triage preserves the selected test results and unreviewed gaps', async (t) => {
  const { dir, put } = fixture(t)
  put('api.test.ts', suite + "test('price',()=>assert.equal(price(2),4)); test.todo('pending')")
  const r = await review(dir, 'main', goal, true, stub([], 'test', true))
  assert.equal(r.evidence.diff, undefined)
  assert.equal(r.evidence.test?.summary.distinguishes, 1)
  assert.equal(reviewExit(r), 3)
  assert.match(describeReview(r), /triage failed/)
})

test('No test path or executable command can be supplied by a decision', async (t) => {
  const { dir, put } = fixture(t)
  put('api.test.ts', suite)
  await assert.rejects(review(dir, 'main', goal, true, stub([], 'cat /tmp/x')), /Unknown tool/)
  const r = await review(dir, 'main', goal, true, stub([], 'diff'))
  assert.deepEqual(r.plan.tests, ['api.test.ts'])
  assert.equal(r.evidence.test?.summary.unknown, 1)
  assert.equal(reviewExit(r), 3)
})

test('A long one-line change is visible in a small excerpt, even without tests', async (t) => {
  const { dir, put } = fixture(t)
  const source = ' '.repeat(5000)
  put('helper.cjs', source + 'module.exports=11')
  const commit = (...args: string[]) => execFileSync('git', args, { cwd: dir })
  commit('add', 'helper.cjs')
  commit(
    '-c',
    'user.name=Demo',
    '-c',
    'user.email=demo@example.org',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'helper',
  )
  put('helper.cjs', source + 'module.exports=42')
  const inputs: unknown[] = []
  const r = await review(dir, 'main', goal, false, stub(inputs))
  assert.equal(r.plan.tool, 'diff')
  assert.match(JSON.stringify(inputs[1]), /exports=42/)
  assert.ok(JSON.stringify(inputs[1]).length < 3000)
})

test('A decision cannot leave out the test closest to a change', async (t) => {
  const { dir, put } = fixture(t)
  put('api.test.ts', suite + "test('same price',()=>assert.equal(price(4),5))")
  const r = await review(dir, 'main', goal, true, stub([], 'diff'))
  assert.equal(r.plan.tool, 'diff')
  assert.equal(r.evidence.test?.summary.regression, 1)
  assert.equal(reviewExit(r), 1)
})

test('A passing test does not stand in for a selected diff that compared nothing', async (t) => {
  const { dir, put } = fixture(t)
  put('api.ts', 'export function price(x:number){\n return x-(-1)\n}')
  put('api.test.ts', suite + "test('same price',()=>assert.equal(price(Number('4')),5))")
  const r = await review(dir, 'main', goal, true, stub([], 'both'))
  assert.equal(r.evidence.test?.summary.passing, 1)
  assert.equal(r.evidence.diff!.summary.attempts, r.evidence.diff!.summary.inconclusive)
  assert.equal(reviewExit(r), 3)
})

test('A new passing test cannot displace the existing test that fails', async (t) => {
  const { dir, put, commit } = fixture(t)
  put('api.ts', 'export function price(x:number){\n return x+1\n}')
  put('cart.ts', "import {price} from './api.ts'\nexport const total=(x:number)=>price(x)*2")
  put(
    'cart.test.ts',
    suite.replace("{price} from './api.ts'", "{total} from './cart.ts'") +
      "test('total',()=>assert.equal(total(4),10))",
  )
  commit()
  put('api.ts', 'export function price(x:number){\n return x===4?6:x+1\n}')
  const run = async () => {
    const r = await review(dir, 'main', goal, true, stub([], 'diff'))
    return { tests: r.plan.tests, exit: reviewExit(r), notes: r.warnings.join(' ') }
  }
  assert.deepEqual([(await run()).tests, (await run()).exit], [['cart.test.ts'], 1])
  put('api.test.ts', suite + "test('one',()=>assert.equal(price(1),2))")
  const added = await run()
  assert.deepEqual([added.tests, added.exit], [['cart.test.ts', 'api.test.ts'], 1])
  // Removing the failing test leaves its question open.
  rmSync(join(dir, 'cart.test.ts'))
  const removed = await run()
  assert.equal(removed.exit, 3)
  assert.match(removed.notes, /Deleted test files: cart\.test\.ts/)
})

test('Passing tests that never import the change are not evidence about it', async (t) => {
  const { dir, put, commit } = fixture(t)
  put('other.test.ts', "import test from 'node:test'\ntest('unrelated',()=>{})")
  put('usage.ts', "import {price} from './api.ts'\nprice(4)")
  commit()
  put('api.ts', 'export function price(x:number){\n return 2+x\n}')
  const exit = async (tool: string) => reviewExit(await review(dir, 'main', goal, true, stub([], tool)))
  assert.equal(await exit('test'), 3)
  // A comparable replay of the changed file is.
  assert.equal(await exit('both'), 0)
})

test('Review flags a changed expectation even if the rewritten case passes', async (t) => {
  const { dir, put, commit } = fixture(t)
  put('api.ts', 'export function price(x:number){return x+1}')
  put('api.test.ts', suite + "test('fee',()=>assert.equal(price(4),5))")
  commit()
  put('api.ts', 'export function price(x:number){return x+2}')
  put('api.test.ts', suite + "test('fee',()=>assert.equal(price(4),6))")
  const result = await review(dir, 'HEAD', goal, true, stub([], 'test'))
  assert.equal(result.evidence.test?.summary.distinguishes, 1)
  assert.equal(reviewExit(result), 3)
  assert.match(describeReview(result), /CHANGED EXPECTATION.*fee/)
})
