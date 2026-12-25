import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { inTemporaryFolder } from '../src/interrupt.ts'
import { cli, price, repo, shop } from './repo.ts'

// Say that it started, then keep the processor busy like a stuck loop. It ends
// by itself, so a failure here can't slow the machine down for long.
const stuck = `import { appendFileSync } from 'node:fs'
appendFileSync(process.env.STARTED!, process.pid + '\\n')
const end = Date.now() + 40_000
while (Date.now() < end) {}
`
async function until(done: () => boolean, what: string) {
  const end = Date.now() + 20_000
  while (!done()) {
    assert.ok(Date.now() < end, what)
    await wait(20)
  }
}
const running = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}
// Its own temporary folder and process group, as in a terminal.
function start(cwd: string, args: string[], input = '', path = process.env.PATH) {
  const temp = join(dirname(cwd), 'temp')
  const log = join(dirname(cwd), 'started')
  mkdirSync(temp)
  writeFileSync(log, '')
  const child = spawn(process.execPath, [cli, ...args], {
    cwd,
    detached: true,
    env: { ...process.env, TMPDIR: temp, STARTED: log, PATH: path },
  })
  let said = ''
  child.stdout.on('data', (s) => (said += s))
  child.stderr.on('data', (s) => (said += s))
  child.stdin.on('error', () => {})
  child.stdin.end(input)
  const ended = once(child, 'close')
  return {
    pid: child.pid!,
    started: () => readFileSync(log, 'utf8').split('\n').filter(Boolean).map(Number),
    folders: () => readdirSync(temp),
    end: async () => ({ signal: (await ended)[1], said }),
  }
}

test('Stopping jibe also stops the code it started and removes its copies', async (t) => {
  for (const cmd of ['test', 'try']) {
    const { cwd, put } = repo(t, { ...shop, 'test/shop.test.ts': stuck })
    put('src/price.ts', price(2))
    const run = start(cwd, [cmd, 'main'], stuck)
    try {
      await until(() => run.started().length === 2, cmd + ' runs both sides')
      assert.equal(run.folders().length, 1)
      // Only jibe gets this one, as when a script or an agent stops a command.
      process.kill(run.pid, 'SIGTERM')
      const { signal, said } = await run.end()
      assert.equal(signal, 'SIGTERM', 'it ends as interrupted, never as a result')
      assert.equal(said, '')
      assert.deepEqual(run.folders(), [], cmd)
      await until(() => !run.started().some(running), cmd + ' left its code running')
    } finally {
      for (const pid of run.started().filter(running)) process.kill(pid, 'SIGKILL')
    }
  }
})

test('Ctrl-C during a Git step is an interruption and not a Git error', async (t) => {
  const { cwd, put } = repo(t, shop)
  put('src/price.ts', price(2))
  const git = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim()
  const bin = join(dirname(cwd), 'bin')
  mkdirSync(bin)
  const slow = `#!/bin/sh
case "$*" in *read-tree*) echo $$ >> "$STARTED"; exec sleep 20;; esac
exec '${git}' "$@"
`
  writeFileSync(join(bin, 'git'), slow, { mode: 0o755 })
  const run = start(cwd, ['test', 'main'], '', bin + delimiter + process.env.PATH)
  await until(() => run.started().length === 1, 'Git is making the copies')
  // A terminal sends Ctrl-C to jibe and to Git at the same time.
  process.kill(-run.pid, 'SIGINT')
  assert.deepEqual(await run.end(), { signal: 'SIGINT', said: '' })
  assert.deepEqual(run.folders(), [])
})

test('jibe listens for signals only while it has something to clean up', async () => {
  // A listener would make Ctrl-C wait until a long comparison ends.
  const listeners = () => ['SIGINT', 'SIGTERM', 'SIGHUP'].map((s) => process.listenerCount(s))
  const before = listeners()
  await inTemporaryFolder('jibe-listen-', async () => {
    assert.deepEqual(listeners(), before.map((n) => n + 1))
  })
  assert.deepEqual(listeners(), before)
  await assert.rejects(inTemporaryFolder('jibe-listen-', () => Promise.reject(Error('no'))), /^Error: no$/)
  assert.deepEqual(listeners(), before)
})
