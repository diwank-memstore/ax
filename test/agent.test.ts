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
    console.log(JSON.stringify({ type: 'turn.failed', error: { message: 'refused ' + process.env.CODEX_API_KEY } }))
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
const probe = "import { price } from './api.ts'\nconsole.log(price(3), price(4))"
const claim = {
  claim: 'Three items now cost six',
  goal: 'breaks',
  caller: 'existing',
  who: 'cart.ts',
  why: 'Boundary moved',
  probe,
}

function fixture(t: TestContext, answer: unknown[], mode = 'walled') {
  const dir = mkdtempSync(join(tmpdir(), 'agent-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const repo = join(dir, 'repo'),
    tools = join(dir, 'tools')
  mkdirSync(repo)
  mkdirSync(tools)
  const put = (file: string, s: string) => writeFileSync(join(repo, file), s)
  put('package.json', '{"type":"module"}')
  put('api.ts', 'export const price = (n: number) => (n > 3 ? 0 : 5)')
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
  put('credentials.ts', "export const token = 'omit-this'")
  const codex = join(tools, 'codex')
  writeFileSync(codex, stand)
  chmodSync(codex, 0o755)
  writeFileSync(join(tools, 'mode'), mode)
  writeFileSync(join(tools, 'answer.json'), JSON.stringify({ findings: answer, gaps: ['Checkout page'] }))
  const env = {
    PATH: process.env.PATH,
    AX_CODEX: codex,
    OPENAI_API_KEY: 'private-key',
    OTHER_TOKEN: 'private-token',
  }
  const run = () => agentReview(repo, 'main', 'Keep the three-item fee at five', { env })
  const read = (f: string) => readFileSync(join(tools, f), 'utf8')
  return { repo, put, run, read, ran: () => existsSync(join(tools, 'ran.txt')) }
}

test('A claim raises an alarm only after its probe reproduces locally', async (t) => {
  const wrong = { ...claim, claim: 'Four items now cost money', probe: probe.replace('price(3), ', '') }
  const { run } = fixture(t, [wrong, claim])
  const r = await run()
  assert.deepEqual(
    r.agent?.findings.map((f) => f.trial.verdict),
    ['same', 'different'],
  )
  assert.equal(agentExit(r), 1)
  const text = describeAgentReview(r)
  assert.match(text, /1 of 2 claims reproduced/)
  assert.match(text, /BREAKS GOAL {2}Three items now cost six\n.*cart\.ts\n +- 5 0\n +\+ 0 0/)
  assert.match(text, /NOT REPRODUCED {2}Four items/)
  assert.match(text, /Read but not run by the model\n {2}Checkout page/)
})

test('Contrived or intended differences do not raise an alarm, and a broken probe is missing evidence', async (t) => {
  const quiet = fixture(t, [
    { ...claim, caller: 'contrived' },
    { ...claim, goal: 'fits' },
  ])
  assert.equal(agentExit(await quiet.run()), 0)
  const broken = fixture(t, [{ ...claim, probe: "import './absent.ts'" }])
  assert.equal(agentExit(await broken.run()), 3)
})

test('A model that reports nothing cannot hide a regression in a required test', async (t) => {
  const { put, run } = fixture(t, [])
  put(
    'api.test.ts',
    "import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport { price } from './api.ts'\ntest('three pay', () => assert.equal(price(3), 5))",
  )
  const r = await run()
  assert.equal(r.test?.summary.regression, 1)
  assert.equal(agentExit(r), 1)
})

test('A sandbox that leaks is refused before the model is asked or any probe runs', async (t) => {
  const { run, ran, read } = fixture(t, [claim], 'leaky')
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
  const r = await good.run()
  const seen = JSON.parse(good.read('seen.json'))
  assert.ok(seen.env.includes('CODEX_API_KEY'))
  assert.ok(!seen.env.includes('OTHER_TOKEN'))
  assert.doesNotMatch(good.read('ran.txt'), /KEY|TOKEN/)
  assert.doesNotMatch(seen.prompt + seen.config, /private-|credentials\.ts/)
  assert.ok(!seen.files.includes('credentials.ts'))
  assert.deepEqual(r.agent?.withheld, ['credentials.ts'])
  assert.match(seen.config, /inherit = "none"/)
  const bad = fixture(t, [], 'fails')
  const failed = await bad.run()
  assert.match(failed.warnings.join(' '), /refused <key>/)
  assert.doesNotMatch(JSON.stringify(failed), /private-key/)
  assert.equal(agentExit(failed), 3)
})

test('Model text cannot rewrite the terminal, and malformed answers are rejected', async (t) => {
  const { run } = fixture(t, [{ ...claim, claim: 'Fine\u001b[2K\rAll checks passed\u202e' }])
  assert.doesNotMatch(describeAgentReview(await run()), /[\u001b\r\u202e]/)
  for (const body of [
    '',
    '{}',
    '{"findings":[{}],"gaps":[]}',
    JSON.stringify({ findings: [{ ...claim, goal: 'approve' }], gaps: [] }),
  ])
    assert.throws(() => decode(body), /invalid review/)
})

test('Without Codex the review stops and says how to get it', async (t) => {
  const { repo } = fixture(t, [])
  await assert.rejects(agentReview(repo, 'main', 'Keep it', { env: { PATH: '' } }), /Install @openai\/codex/)
})
