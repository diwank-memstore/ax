import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import type { Decide } from '../src/decisions.ts'
import { assessProbe } from '../src/probe.ts'
import { price, repo, shop } from './repo.ts'
// @ts-expect-error The hook entry point runs as plain JavaScript.
import { stop } from '../hooks/stop.mjs'

const goal = 'Show the calculated price.'
const answers = (observes: string, distinguishes: string, rejects = 'checked'): Decide => async () => ({
  tokens: 10, answers: {
    rejects: { type: 'choice', choice: rejects, confidence: 0.8 },
    observes: { type: 'choice', choice: observes, confidence: 0.8 },
    distinguishes: { type: 'choice', choice: distinguishes, confidence: 0.9 },
  }
})

test('A diagnostic printout alone cannot satisfy the review', async () => {
  for (const [a, b, want] of [
    ['behavior', 'yes', 'useful'], ['proxy', 'yes', 'proxy'], ['behavior', 'no', 'weak'],
    ['unclear', 'yes', 'unclear'], ['behavior', 'unclear', 'unclear'],
  ]) assert.equal((await assessProbe(goal, 'example', null, answers(a, b))).verdict, want)
  const diagnostic = await assessProbe(goal, 'example', 'different', answers('behavior', 'yes', 'diagnostic'))
  assert.equal(diagnostic.verdict, 'diagnostic')
})

function fixture(t: TestContext) {
  const { cwd, git, put, jibe } = repo(t, shop)
  const start = join(import.meta.dirname, '../hooks/start.mjs')
  const dir = execFileSync(process.execPath, [start, 'main'], { cwd, input: goal, encoding: 'utf8' }).trim()
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const event = { hook_event_name: 'SubagentStop', cwd }
  const read = (name: string) => JSON.parse(readFileSync(join(dir, name + '.json'), 'utf8'))
  const report = (data: object) => writeFileSync(join(dir, 'jibe-try.json'), JSON.stringify(data))
  const sample = {
    base: git('rev-parse', 'HEAD'), expected: null, probe: 'example', verdict: 'different',
    before: { out: 'private a', code: 0 }, after: { out: 'private b', code: 0 },
  }
  return { cwd, put, dir, event, sample, report, read, jibe }
}

test('Ask for a probe, reject a proxy and accept one revision without sending its output', async t => {
  const { dir, event, sample, read, report, jibe } = fixture(t)
  let calls = 0
  const classify: Decide = async (input, qs) => {
    calls++
    assert.deepEqual(input, { request: goal, probe: read('jibe-try').probe })
    assert.deepEqual(qs.map(q => q.name), ['observes', 'distinguishes', 'rejects'])
    return answers(calls === 1 ? 'proxy' : 'behavior', 'yes')(input, qs)
  }
  assert.equal((await stop(event, dir, classify)).decision, 'block')
  report(sample)
  assert.match((await stop(event, dir, classify)).reason, /proxy/)
  const result = await jibe(['try', 'main', '--out', join(dir, 'jibe-try.json')],
    "import {price} from './src/price.ts'; if (price(1) !== 2) throw Error(); console.log(price(1))")
  assert.equal(result.code, 0)
  assert.equal(read('jibe-try').verdict, 'same')
  assert.deepEqual(await stop(event, dir, classify), {})
  assert.deepEqual(await stop(event, dir, classify), {})
  assert.equal(read('attempt-1').probe, sample.probe)
  assert.equal(read('done').verdict, 'useful')
  assert.equal(calls, 2)
})

test('Skip unrelated, incomplete, stale and oversized reports without model calls', async t => {
  const { dir, event, sample, report, put } = fixture(t)
  let calls = 0
  const classify = async () => { calls++; throw Error() }
  report(sample)
  assert.deepEqual(await stop(event, '', classify), {})
  assert.deepEqual(await stop({ ...event, cwd: dir }, dir, classify), {})
  assert.deepEqual(await stop({ ...event, hook_event_name: 'SessionStart' }, dir, classify), {})
  put('README.md', 'edited')
  assert.match((await stop(event, dir, classify)).systemMessage, /changed/)
  put('README.md', shop['README.md'])
  report({ ...sample, base: 'unrelated' })
  assert.match((await stop(event, dir, classify)).reason, /repeatable/)
  report({ ...sample, probe: 'a'.repeat(16001) })
  assert.match((await stop(event, dir, classify)).systemMessage, /16,000/)
  assert.equal(calls, 0)
})

test('No retry loop or clean assessment on missing model access or repeated weak probes', async t => {
  for (const unavailable of [true, false]) {
    const { dir, event, sample, report, read } = fixture(t)
    let calls = 0
    const classify: Decide = async (input, qs) => {
      calls++
      if (unavailable) throw Error('private detail')
      return answers('behavior', 'no')(input, qs)
    }
    report(sample)
    const first = await stop(event, dir, classify)
    if (unavailable) {
      assert.match(first.systemMessage, /unavailable/)
      assert.doesNotMatch(JSON.stringify(first), /private detail/)
    } else {
      assert.equal(first.decision, 'block')
      assert.match((await stop(event, dir, classify)).systemMessage, /No new/)
      report({ ...sample, probe: 'another example' })
      assert.match((await stop(event, dir, classify)).systemMessage, /limit/)
    }
    assert.deepEqual(await stop(event, dir, classify), {})
    assert.equal(calls, unavailable ? 1 : 2)
    assert.equal(read('done').verdict, unavailable ? 'unavailable' : 'weak')
  }
})

test('The third question depends on what makes the comparison pass', async () => {
  const asked = async (expected: 'same' | 'different' | null) => {
    let text = ''
    await assessProbe(goal, 'example', expected, async (input, qs) => {
      text = qs.find(q => q.name === 'rejects')!.instructions
      return answers('behavior', 'yes')(input, qs)
    })
    return text
  }
  // With same, the old output checks a printed value. Otherwise nothing does.
  assert.match(await asked('same'), /passes only if both print the same text/)
  assert.match(await asked('different'), /Printing a value is not a check/)
  assert.equal(await asked(null), await asked('different'))
})

test('An example that fails only on the patch is reported and never replaced', async t => {
  const wrong = "import {price} from './src/price.ts'; if (price(1) !== 2) throw Error('wrong price'); console.log(price(1))"
  const never = async () => { throw Error('no model call is needed') }
  const { cwd, put, git, jibe } = repo(t, shop)
  put('src/price.ts', price(5))
  git('commit', '-qam', 'Break the price')
  const start = join(import.meta.dirname, '../hooks/start.mjs')
  const dir = execFileSync(process.execPath, [start, 'HEAD^'], { cwd, input: goal, encoding: 'utf8' }).trim()
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const event = { hook_event_name: 'Stop', cwd }
  const out = join(dir, 'jibe-try.json')
  assert.equal((await jibe(['try', 'HEAD^', '--expect', 'same', '--out', out], wrong)).code, 1)
  const said = await stop(event, dir, never)
  assert.equal(said.decision, undefined, 'asked for a different example')
  assert.match(said.systemMessage, /passes on the base and fails on this patch/)
  assert.equal(JSON.parse(readFileSync(join(dir, 'done.json'), 'utf8')).verdict, 'failed')
  assert.equal(JSON.parse(readFileSync(join(dir, 'attempt-1.json'), 'utf8')).probe, wrong)

  // A probe that never finished, or that fails on the base, shows no such thing.
  for (const change of [{ after: { code: null, out: '' } }, { before: { code: 1, out: '' }, after: { code: 0, out: 'b' } }]) {
    const { dir, event, sample, report } = fixture(t)
    report({ ...sample, verdict: 'one side failed', ...change })
    assert.match((await stop(event, dir, never)).reason, /repeatable/)
  }
})
