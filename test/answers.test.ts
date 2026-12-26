import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { decide, describe, file, save, settle } from '../src/answers.ts'
import { analyze } from '../src/diff.ts'

const loose = `const numeric = (s: string) => s.trim() !== '' && !Number.isNaN(Number(s))
export function isNumeric(s: string) { return numeric(s) }
export function assertNumeric(s: string) { if (!numeric(s)) throw new TypeError('not numeric') }`
const strict = loose.replace("s.trim() !== ''", "s !== '' && s === s.trim()")
const calls = "import { isNumeric, assertNumeric } from './api'; isNumeric('1'); assertNumeric('1')"
// Legacy multi-call records are still replayed. These fixtures explicitly approve the full set.
const person = { all:true, rule: 'Padding is invalid', by: 'Owner A', source: 'PR 1' }

function fixture(t: TestContext, before: string, after: string) {
  const dir = mkdtempSync(join(tmpdir(), 'jibe-answers-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir })
  // Replaying is slow. Reuse a report until a file or the baseline changes.
  let last: ReturnType<typeof analyze> | undefined
  const report = () => (last ??= analyze(dir, 'main'))
  const put = (name: string, text: string) => {
    last = undefined
    writeFileSync(join(dir, name), text)
  }
  const commit = () => {
    last = undefined
    git('add', '-A')
    const id = ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgSign=false']
    git(...id, 'commit', '-qm', 'step')
  }
  git('init', '-q', '-b', 'main')
  put('api.ts', before)
  put('api.test.ts', calls)
  commit()
  put('api.ts', after)
  return { put, commit, report, ask: () => settle(dir, report()), dir }
}

test('One changed helper asks one question, and an answer stops it being asked again', (t) => {
  const repo = fixture(t, loose, strict)
  const [question, ...others] = repo.ask().questions
  assert.deepEqual(others, [])
  assert.deepEqual(question.exports.sort(), ['api.ts#assertNumeric', 'api.ts#isNumeric'])
  save(repo.dir, decide(repo.report(), { ...person, keep: 'after' }))
  const settled = repo.ask()
  assert.deepEqual([settled.questions, settled.broken], [[], []])
  assert.equal(settled.kept.length, 4)
})

test('A decision names an outcome, so it catches a reversal after its tests are gone', (t) => {
  const repo = fixture(t, loose, strict)
  save(repo.dir, decide(repo.report(), { ...person, keep: 'after' }))
  repo.put('api.test.ts', '')
  repo.commit()
  repo.put('api.ts', loose)
  assert.equal(repo.report().summary.differences, 0)
  const settled = repo.ask()
  assert.equal(settled.broken.length, 4)
  assert.match(describe(settled), /BREAKS A DECISION  Padding is invalid\n  Owner A/)
})

test('Keeping the old outcome rejects the new one, and either accepts both', (t) => {
  const repo = fixture(t, loose, strict)
  save(repo.dir, decide(repo.report(), { ...person, keep: 'before' }))
  assert.equal(repo.ask().broken.length, 4)
  repo.put(file, '')
  save(repo.dir, decide(repo.report(), { ...person, keep: 'either' }))
  const settled = repo.ask()
  assert.deepEqual([settled.broken.length, settled.questions.length, settled.kept.length], [0, 0, 4])
})

test('Either means the two answers on record, and a third one breaks the decision', (t) => {
  const fee = (free: string) => 'export function fee(n: number) { return ' + free + ' }'
  const repo = fixture(t, fee('5'), fee('n === 4 ? 0 : 5'))
  repo.put('api.test.ts', "import { fee } from './api'; fee(4)")
  save(repo.dir, decide(repo.report(), { rule: 'Four may ship free', by: 'Owner A', source: 'PR 1', keep: 'either' }))
  for (const body of ['5', '0']) {
    repo.put('api.ts', fee(body))
    assert.deepEqual([repo.ask().kept.length, repo.ask().broken.length], [1, 0], body)
  }
  repo.put('api.ts', fee('99'))
  const settled = repo.ask()
  assert.equal(settled.broken.length, 1)
  assert.match(describe(settled), /BREAKS A DECISION  Four may ship free[^]*wanted 5 or 0, got 99/)
})

test('Nobody can record an answer without a person and a source, or remove one quietly', (t) => {
  const repo = fixture(t, loose, strict)
  const report = repo.report()
  assert.throws(() => decide(report, { ...person, by: '', keep: 'after' }), /--by and --source/)
  assert.throws(() => decide(report, { ...person, source: '', keep: 'after' }), /--by and --source/)
  save(repo.dir, decide(report, { ...person, keep: 'after' }))
  repo.commit()
  repo.put('api.ts', loose)
  repo.put(file, '')
  const settled = repo.ask()
  assert.deepEqual(
    settled.edited.map((a) => a.rule),
    ['Padding is invalid'],
  )
  assert.match(describe(settled), /EDITS A DECISION/)
  repo.put(file, 'not json')
  repo.commit()
  repo.put(file, '')
  repo.put('api.ts', strict)
  assert.throws(repo.ask, /^Error: Line 1 of decisions\.jsonl in \w{9} isn't a decision/)
})

test('A new input on a decided export is still a question', (t) => {
  const repo = fixture(t, loose, strict)
  save(repo.dir, decide(repo.report(), { ...person, keep: 'after' }))
  repo.commit()
  repo.put('api.ts', strict.replace("s !== ''", "s !== '' && s.length < 2"))
  const settled = repo.ask()
  assert.equal(settled.broken.length, 0)
  assert.equal(settled.questions.length, 1)
  assert.deepEqual(settled.questions[0].related, ['Padding is invalid'])
})

test('Having no evidence is reported instead of having nothing to decide', (t) => {
  const repo = fixture(t, loose, strict)
  repo.put('api.test.ts', '')
  repo.put('api.ts', loose)
  repo.commit()
  repo.put('api.ts', strict)
  const settled = repo.ask()
  assert.deepEqual([settled.questions.length, settled.blind], [0, 2])
  assert.match(describe(settled), /^NO EVIDENCE for 2 exports/)
})

test('A decided call that cannot run is unchecked, and the command does not exit cleanly', (t) => {
  const repo = fixture(t, loose, strict)
  save(repo.dir, decide(repo.report(), { ...person, keep: 'after' }))
  repo.commit()
  repo.put('api.ts', strict.replace('return numeric(s)', 'while (true) {}'))
  const jibe = join(import.meta.dirname, '../src/cli.ts')
  const run = spawnSync(process.execPath, [jibe, 'ask', 'main'], { cwd: repo.dir, encoding: 'utf8' })
  assert.match(run.stdout, /decided calls could not run/)
  assert.equal(run.status, 3)
})
