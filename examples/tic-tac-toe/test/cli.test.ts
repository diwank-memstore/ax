import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { readSpec } from '../spec.ts'

function play(input: string[], args: string[] = [], exit = 0) {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, '../play.ts'), ...args], {
    encoding: 'utf8',
    input: input.join('\n') + '\n',
    timeout: 5000,
  })
  assert.equal(r.status, exit, r.stderr)
  return r.stdout
}

test('O wins. X opens the next round. A draw then gives O the opening move.', () => {
  const out = play([...'142596', 'y', ...'123546879', 'yes', 'q'])
  assert.match(out, /O wins!.*O 1/)
  assert.match(out, /Round 2.*X opens.*O 1/)
  assert.match(out, /Round 3.*O opens.*O 1.*Draws 1/)
  assert.match(out, /Round 3[^]*1 │ 2 │ 3[^]*O to play/)
})

test('Three rule choices, explicit approval and safe reuse of the saved examples', (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'rematch-'))
  t.after(() => rmSync(tmp, { recursive: true, force: true }))
  const file = join(tmp, 'table.md')
  const args = ['--choose', '--save', file]
  play(['X', 'O', 'n'], args)
  assert.equal(existsSync(file), false)
  const out = play(['O', 'y', ...'142596', 'n'], args)
  assert.match(out, /Rematch\? O opens/)
  assert.doesNotMatch(out, /ended in a draw/)
  const saved = readFileSync(file, 'utf8')
  assert.equal(readSpec(saved)('X', 'O'), 'O')
  assert.match(play([...'142596', 'no'], ['--rules', file]), /Rematch\? O opens/)
  assert.match(play(['X', 'X', 'y', ...'123546879', 'n'], ['--choose']), /Rematch\? X opens/)
  assert.match(play(['X', 'O', 'y', ...'123546879', 'n'], ['--choose']), /Rematch\? O opens/)
  play(['X', 'X', 'y'], args, 1)
  assert.equal(readFileSync(file, 'utf8'), saved)
  assert.throws(
    () => readSpec(saved.replace("nextStarter('X', 'O')", "nextStarter('X', 'X')")),
    /Duplicate/,
  )
  assert.throws(() => readSpec(saved.replace(/^nextStarter\('X', 'X'\).*\n/m, '')), /six/)
})
