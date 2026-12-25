import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { agentExit, agentReview, describeAgentReview } from '../src/agent-review.ts'
import { decode } from '../src/agent.ts'

// Stands in for Codex. It records what it was given, returns a saved answer and
// runs sandbox commands directly. Only a real sandbox can pass the canary, so
// the walled mode answers that one check.
const stand = `#!/usr/bin/env node
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const { join } = require('node:path')
const args = process.argv.slice(2), at = (f) => join(__dirname, f)
const mode = fs.readFileSync(at('mode'), 'utf8')
if (args[0] === 'exec') {
  const cwd = args[args.indexOf('-C') + 1]
  fs.writeFileSync(at('seen.json'), JSON.stringify({ env: Object.keys(process.env), prompt: fs.readFileSync(0, 'utf8'),
    config: fs.readFileSync(join(process.env.CODEX_HOME, 'config.toml'), 'utf8'), files: fs.readdirSync(join(cwd, '../after')) }))
  if (mode === 'fails') {
    const key = process.env.CODEX_API_KEY
    console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'refused ' + key + '. Incorrect API key provided: ' + key.slice(0, 5) + '***.' } }))
    process.exit(1)
  }
  fs.copyFileSync(at('answer.json'), args[args.indexOf('-o') + 1])
  console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 40, output_tokens: 2 } }))
} else {
  const command = args.slice(args.indexOf('--') + 1)
  if (mode !== 'leaky' && command.some((a) => a.endsWith('canary.mjs'))) console.log('{"read":false,"connect":false,"pipes":true}')
  else {
    fs.appendFileSync(at('ran.txt'), Object.keys(process.env).join(' ') + '\\n')
    process.exit(spawnSync(command[0], command.slice(1), { stdio: 'inherit', cwd: args[args.indexOf('-C') + 1] }).status)
  }
}
`
const setup = "import { price } from './api.ts'"
const claim = {
  claim: 'Three items are now free',
  goal: 'breaks',
  caller: 'existing',
  who: 'cart.ts',
  why: 'Boundary moved',
  setup,
  expression: 'price(3)',
  before: '5',
  after: '0',
}
const steady = { setup, expression: 'price(1)', value: '5' }

function fixture(
  t: TestContext,
  findings: unknown[],
  {
    held = [] as unknown[],
    gaps = [] as string[],
    mode = 'walled',
    base = {} as Record<string, string>,
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), 'agent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const repo = join(dir, 'repo'),
    tools = join(dir, 'tools')
  mkdirSync(repo)
  mkdirSync(tools)
  const put = (file: string, s: string) => writeFileSync(join(repo, file), s)
  put('package.json', '{"type":"module"}')
  put('api.ts', 'export const price = (n: number) => (n > 3 ? 0 : 5)')
  for (const [file, s] of Object.entries(base)) put(file, s)
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo })
  git('init', '-q', '-b', 'main')
  git('add', '.')
  git(
    '-c',
    'user.name=Demo',
    '-c',
    'user.email=demo@example.org',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'base',
  )
  put('api.ts', 'export const price = (n: number) => (n > 2 ? 0 : 5)')
  const codex = join(tools, 'codex')
  writeFileSync(codex, stand)
  chmodSync(codex, 0o755)
  writeFileSync(join(tools, 'mode'), mode)
  writeFileSync(join(tools, 'answer.json'), JSON.stringify({ findings, held, gaps }))
  const env = {
    PATH: process.env.PATH,
    JIBE_CODEX: codex,
    OPENAI_API_KEY: 'private-key',
    OTHER_TOKEN: 'private-token',
  }
  const run = () => agentReview(repo, 'main', 'Keep the three-item fee at five', { env })
  const read = (f: string) => readFileSync(join(tools, f), 'utf8')
  return { repo, put, run, read, ran: () => existsSync(join(tools, 'ran.txt')) }
}

const priceTest = (body: string) =>
  "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { price } from './api.ts'\ntest('price', () => " +
  body +
  ')'

test('A claim raises an alarm only when its own observation shows it', async (t) => {
  const { run } = fixture(t, [claim], { gaps: ['Checkout page'] })
  const r = await run()
  assert.equal(r.agent?.findings[0].check.verdict, 'confirmed')
  assert.equal(agentExit(r), 1)
  const text = describeAgentReview(r)
  assert.match(text, /1 of 1 claims confirmed/)
  assert.match(text, /BREAKS GOAL {2}price\(3\) {2}5 → 0\n +model says {2}Three items are now free/)
  assert.match(text, /Open, according to the model\n {2}Checkout page/)
})

test('An unrelated difference cannot support a claim', async (t) => {
  // Three items change. The claim is about four, which cost nothing before too.
  const four = { ...claim, claim: 'Four items are now free', expression: 'price(4)' }
  const noisy = { ...four, setup: setup + '\nconsole.log(price(3))' }
  const bundled = { ...four, expression: '[price(3), price(4)]', before: '[ 5, 5 ]', after: '[ 5, 0 ]' }
  const forged = { ...four, setup: setup + "\nconsole.log('jibe observed ' + (price(3) ? 5 : 0))" }
  const equal = { ...claim, expression: 'price(1)', after: '5' }
  const [wrong, same, mixed] = await Promise.all(
    [[four, noisy, bundled, forged], [equal], [four, claim]].map((f) =>
      fixture(t, f, { held: [steady] }).run(),
    ),
  )
  assert.deepEqual(
    wrong.agent?.findings.map((f) => f.check.verdict),
    Array(4).fill('contradicted'),
  )
  assert.equal(agentExit(wrong), 3)
  assert.match(describeAgentReview(wrong), /0 of 4 claims confirmed[^]*NOT CONFIRMED[^]*This is not a pass/)
  assert.equal(agentExit(same), 3)
  // A wrong claim does not hide a right one.
  assert.equal(agentExit(mixed), 1)
})

test('Silence passes only when completed checks cover every changed file', async (t) => {
  const exit = async (options: object, findings: unknown[] = [], file?: string) => {
    const { put, run } = fixture(t, findings, options)
    if (file) put(file, priceTest('assert.equal(price(1), 5)'))
    return agentExit(await run())
  }
  const exits = await Promise.all([
    exit({}),
    exit({ gaps: ['The four-item fee'] }),
    exit({ held: [steady] }),
    exit({}, [], 'api.test.ts'),
    exit({ held: [steady], gaps: ['The four-item fee'] }),
    // A check that never loads api.ts, one with the wrong value, and one that
    // should have held and did not.
    exit({ held: [{ setup: '', expression: '1 + 1', value: '2' }] }),
    exit({ held: [{ ...steady, value: '6' }] }),
    exit({ held: [steady, { ...steady, expression: 'price(3)' }] }),
  ])
  assert.deepEqual(exits, [3, 3, 0, 0, 3, 3, 3, 3])
  // Nor is an unrelated test that passes.
  const { put, run } = fixture(t, [])
  put('other.test.ts', "import test from 'node:test'\ntest('unrelated', () => {})")
  const r = await run()
  assert.equal(r.test?.summary.passing, 1)
  assert.deepEqual(r.unchecked, ['api.ts'])
  assert.equal(agentExit(r), 3)
  // Deleting the test that would fail leaves its question open.
  const base = { 'api.test.ts': priceTest('assert.equal(price(3), 5)') }
  const gone = fixture(t, [], { held: [steady], base })
  rmSync(join(gone.repo, 'api.test.ts'))
  const without = await gone.run()
  assert.deepEqual([without.deleted, without.unchecked, agentExit(without)], [['api.test.ts'], [], 3])
})

test('Contrived or intended differences do not raise an alarm, and a broken probe is missing evidence', async (t) => {
  const quiet = fixture(t, [
    { ...claim, caller: 'contrived' },
    { ...claim, goal: 'fits' },
  ])
  assert.equal(agentExit(await quiet.run()), 0)
  const broken = await fixture(t, [{ ...claim, setup: "import './absent.ts'" }]).run()
  assert.equal(agentExit(broken), 3)
  assert.match(describeAgentReview(broken), /Could not evaluate it\. Error/)
  const thrown = {
    ...claim,
    expression: 'price(3) || missing()',
    before: '5',
    after: 'throws ReferenceError: missing is not defined',
  }
  assert.equal(agentExit(await fixture(t, [thrown]).run()), 1)
})

test('A model that reports nothing cannot hide a regression in a required test', async (t) => {
  const { put, run } = fixture(t, [])
  put('api.test.ts', priceTest('assert.equal(price(3), 5)'))
  const r = await run()
  assert.equal(r.test?.summary.regression, 1)
  assert.equal(agentExit(r), 1)
})

test('A sandbox that leaks is refused before the model is asked or any probe runs', async (t) => {
  const { run, ran, read } = fixture(t, [claim], { mode: 'leaky' })
  const r = await run()
  assert.equal(r.agent, undefined)
  assert.match(r.warnings.join(' '), /did not block local files and network access/)
  assert.equal(agentExit(r), 3)
  assert.ok(ran())
  assert.equal(read('ran.txt').trim().split('\n').length, 1)
  assert.throws(() => read('seen.json'))
})

test('Credentials stay out of probes and errors, and sensitive files are withheld', async (t) => {
  const good = fixture(t, [claim])
  good.put('credentials.ts', "export const token = 'omit-this'")
  const r = await good.run()
  const seen = JSON.parse(good.read('seen.json'))
  assert.ok(seen.env.includes('CODEX_API_KEY'))
  assert.ok(!seen.env.includes('OTHER_TOKEN'))
  assert.doesNotMatch(good.read('ran.txt'), /KEY|TOKEN/)
  assert.doesNotMatch(seen.prompt + seen.config, /private-|credentials\.ts/)
  assert.ok(!seen.files.includes('credentials.ts'))
  assert.deepEqual(r.agent?.withheld, ['credentials.ts'])
  assert.match(seen.config, /inherit = "none"/)
  const bad = fixture(t, [], { mode: 'fails' })
  const failed = await bad.run()
  assert.match(failed.warnings.join(' '), /refused <key>/)
  assert.doesNotMatch(JSON.stringify(failed), /priva/)
  assert.equal(agentExit(failed), 3)
})

test('Model text cannot rewrite the terminal, and malformed answers are rejected', async (t) => {
  const { run } = fixture(t, [{ ...claim, claim: 'Fine\u001b[2K\rAll checks passed\u202e' }])
  assert.doesNotMatch(describeAgentReview(await run()), /[\u001b\r\u202e]/)
  for (const body of [
    '',
    '{}',
    '{"findings":[{}],"held":[],"gaps":[]}',
    '{"findings":[],"gaps":[]}',
    JSON.stringify({ findings: [{ ...claim, goal: 'approve' }], held: [], gaps: [] }),
  ])
    assert.throws(() => decode(body), /invalid review/)
})

test('Without Codex the review stops and says how to get it', async (t) => {
  const { repo } = fixture(t, [])
  await assert.rejects(agentReview(repo, 'main', 'Keep it', { env: { PATH: '' } }), /Install @openai\/codex/)
})

test('An edited assertion cannot make an agent review silently accept a new fee', async (t) => {
  const base = { 'api.test.ts': priceTest('assert.equal(price(3), 5)') }
  const { put, run } = fixture(t, [], { base })
  put('api.test.ts', priceTest('assert.equal(price(3), 0)'))
  const result = await run()
  assert.equal(result.test?.summary.distinguishes, 1)
  assert.equal(result.test?.baseline?.summary.regression, 1)
  assert.equal(agentExit(result), 3)
})
