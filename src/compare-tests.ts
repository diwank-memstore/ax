import { cpSync, existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { unproven } from './behind.ts'
import { withCopies } from './copies.ts'
import { untouched } from './links.ts'
import { comparable, testPath, usable } from './paths.ts'
import { progress } from './progress.ts'
import { runTests, type Case } from './test-runner.ts'
import { KnownError } from './errors.ts'

// An entry point is narrower than the set of files a test may depend on.
export function testEntry(file: string) {
  return (
    usable(file) &&
    (/(?:\.(?:test|spec)|^test)\.[cm]?[jt]s$/i.test(file) ||
      (testPath(file) && /\/test\.[cm]?[jt]s$/i.test(file)))
  )
}
const overlay = (file: string) =>
  testPath(file) || testEntry(file) || /(^|\/)(fixtures|__fixtures__)\//.test(file)
const kinds = ['distinguishes', 'regression', 'passing', 'failing', 'unknown'] as const
type Outcome = (typeof kinds)[number]
type Pair = Pick<Case, 'file' | 'line' | 'column' | 'name'> & {
  result: Outcome
  before: Case[]
  after: Case[]
  reason: string
}
type Suite = {
  ref: string
  base: string
  files: string[]
  notes: string[]
  tests: Pair[]
  summary: Record<Outcome, number>
}

export type TestReport = Suite & {
  // Absent when the exact same tests and helpers are already on both sides.
  baseline?: Suite
  // Changed files that no test seems to have used, so a pass may not cover them.
  unloaded: string[]
  changedChecks: { file: string; change: 'added' | 'removed' | 'edited' }[]
  lost: { file: string; name: string; line: number }[]
}

function result(before: Case[], after: Case[]): { result: Outcome; reason: string } {
  for (const runs of [before, after]) {
    const gap = runs.find((r) => r.status === 'unknown')
    if (gap) return { result: 'unknown', reason: gap.reason }
    if (runs[0].status !== runs[1].status || runs[0].reason !== runs[1].reason)
      return { result: 'unknown', reason: 'Outcome varied on repeat' }
  }
  const b = before[0],
    a = after[0]
  if (a.status === 'assertion')
    return { result: b.status === 'pass' ? 'regression' : 'failing', reason: a.reason }
  return b.status === 'assertion'
    ? { result: 'distinguishes', reason: b.reason }
    : { result: 'passing', reason: '' }
}

// Test names alone can collide across files and suites. Keep gaps visible
// even when another test in the same file is solid evidence.
export function pairTests(rounds: [Case[], Case[], Case[], Case[]]): Pair[] {
  const rows = new Map<string, Case[][]>()
  for (const [i, run] of rounds.entries()) {
    for (const row of run) {
      const key = JSON.stringify([row.file, row.line, row.column, row.name])
      if (!rows.has(key)) rows.set(key, [[], [], [], []])
      rows.get(key)![i].push(row)
    }
  }
  return [...rows.values()].map((runs) => {
    const before = runs.slice(0, 2).flat(),
      after = runs.slice(2).flat()
    const { file, line, column, name } = before[0] ?? after[0]
    const observation = runs.some((r) => r.length !== 1)
      ? {
          result: 'unknown' as const,
          reason:
            runs.flat().find((r) => r.status === 'unknown')?.reason ||
            'Missing or duplicate test in one run',
        }
      : result(before, after)
    return { file, line, column, name, before, after, ...observation }
  })
}

export async function compareTests(
  cwd: string,
  ref: string,
  paths: string[] = [],
  timeoutMs = 60_000,
): Promise<TestReport> {
  const requested = (root: string) => [...new Set(paths.map((path) => relative(root, resolve(cwd, path))))]
  // The old tests can cover a changed file that the new ones don't, so they only look at what's left.
  const runSuite = (baseRef: string, source: 'base' | 'checkout', left?: string[]) =>
    withCopies(
      cwd,
      baseRef,
      overlay,
      async ({ base, root, files, baseOverlay, changed, before, after, hook, temp, notes }) => {
        const log = join(temp, 'loaded')
        writeFileSync(log, '')
        const candidates = files.filter(testEntry)
        const old = baseOverlay.filter(testEntry)
        const available = source === 'base' ? old : candidates
        const selected = paths.length
          ? requested(root).filter((file) => {
              if (source === 'checkout' && !candidates.includes(file) && !old.includes(file))
                throw new KnownError(
                  existsSync(join(root, file))
                    ? file +
                      " isn't a test file that jibe test can run. It takes names such as cart.test.ts, cart.spec.ts and test.ts."
                    : 'There is no test file ' + file + ' in your checkout or on ' + ref + '.',
                )
              return available.includes(file)
            })
          : available.sort()
        const summary = { distinguishes: 0, regression: 0, passing: 0, failing: 0, unknown: 0 }
        const tests: Pair[] = []
        if (!selected.length) {
          if (source === 'checkout')
            notes.push(
              'No candidate Node test files. Use *.test.ts, *.spec.ts or test.ts (or JS equivalents).',
            )
        } else {
          for (const file of selected)
            if (!lstatSync(join(after, file)).isFile()) throw new KnownError(file + ' is a link or a folder. jibe test needs a regular file.')
          // Prepare repeat copies before any test can write into its own tree.
          const repeat = (tree: string) => {
            const other = tree + '-repeat'
            cpSync(tree, other, { recursive: true, verbatimSymlinks: true })
            return other
          }
          const b2 = repeat(before),
            a2 = repeat(after)
          let started = 0
          const starting = (file: string) =>
            progress(
              (source === 'base' ? 'Running the old tests · ' : 'Running tests · ') +
                ++started +
                ' of ' +
                selected.length * 4 +
                ' · ' +
                file,
            )
          const run = (tree: string) => runTests(tree, selected, hook, timeoutMs, starting, log)
          const [b, a] = await Promise.all([run(before), run(after)])
          const [bb, aa] = await Promise.all([run(b2), run(a2)])
          tests.push(...pairTests([b, bb, a, aa]))
          progress()
          for (const t of tests) summary[t.result]++
          const foreign = (file: string) => !readFileSync(join(after, file), 'utf8').includes('node:test')
          if (source === 'checkout' && tests.every((t) => t.result === 'unknown') && selected.every(foreign))
            notes.push(
              "jibe test runs tests written for Node's own test runner, node:test, and none of these import it. To compare calls, use jibe diff " +
                ref +
                ' or jibe try ' +
                ref +
                '.',
            )
        }
        const prior = new Set(baseOverlay)
        const current = new Set(files)
        const changedChecks: TestReport['changedChecks'] = changed.filter(overlay).map((file) => ({
          file,
          change: !prior.has(file) ? 'added' : current.has(file) ? 'edited' : 'removed',
        }))
        // Other tools read hidden files such as .gitignore. Prose has no behavior.
        const open = left ?? changed.filter((f) => !overlay(f) && comparable(f) && !/(^|\/)\./.test(f))
        // Judge the new version of a file by what ran beside it, and a deleted one by the old copy.
        const all = new Set([...files, ...baseOverlay, ...changed])
        const loaded = readFileSync(log, 'utf8').split('\0')
        const unseen = (tree: 'before' | 'after') => {
          const side = new RegExp('^' + tree + '(?:-repeat)?/')
          const those = open.filter((f) => current.has(f) === (tree === 'after'))
          const paths = loaded.filter((f) => side.test(f)).map((f) => f.replace(side, ''))
          return those.length ? untouched(tree === 'after' ? after : before, those, paths, all) : []
        }
        const unloaded = [...unseen('before'), ...unseen('after')].sort()
        return { suite: { ref, base, files: selected, notes, tests, summary }, changedChecks, unloaded }
      },
      source,
    )
  const { suite, changedChecks, unloaded } = await runSuite(ref, 'checkout')
  const report: TestReport = { ...suite, lost: [], changedChecks, unloaded }
  if (!changedChecks.length) return report
  const { suite: old, unloaded: left } = await runSuite(suite.base, 'base', unloaded)
  report.baseline = old
  report.unloaded = left
  // Lines move when a case is inserted. Compare name multiplicity across
  // suites only to signal removals. Each assertion above ran on identical text.
  const count = new Map<string, number>()
  const key = (t: Pair) => JSON.stringify([t.file, t.name])
  for (const t of suite.tests) if (t.after.length) count.set(key(t), (count.get(key(t)) ?? 0) + 1)
  for (const t of old.tests) {
    if (!t.line || !t.before.length) continue
    const n = count.get(key(t)) ?? 0
    if (n) count.set(key(t), n - 1)
    else report.lost.push({ file: t.file, line: t.line, name: t.name })
  }
  return report
}

export function priorEvidence(r: TestReport) {
  if (!r.baseline) return []
  const lines = r.changedChecks.map((c) => 'TEST TREE  ' + c.change + '  ' + c.file)
  const old = r.baseline
  lines.push(
    'Baseline tests on both revisions · ' +
      old.files.length +
      ' files · ' +
      kinds.map((k) => old.summary[k] + ' ' + k).join(' · '),
  )
  for (const t of old.tests)
    if (t.result !== 'passing') {
      const label = t.result === 'regression' ? 'CHANGED EXPECTATION' : t.result.toUpperCase()
      lines.push(
        label +
          '  ' +
          t.file +
          ':' +
          t.line +
          '  ' +
          t.name +
          '  ' +
          t.reason.replace(/\s+/g, ' ').slice(0, 240),
      )
    }
  for (const t of r.lost) lines.push('MISSING OR RENAMED CASE  ' + t.file + ':' + t.line + '  ' + t.name)
  if (old.summary.regression || r.lost.length)
    lines.push('Check whether the approved behavior changed or only its example needs replacing.')
  return lines
}

// newer means the base has code that this checkout lacks. See newerCode.
export function testExit(report: TestReport, expect?: string, newer = false) {
  const s = report.summary
  if (s.regression || s.failing) return 1
  if (expect === 'same' && s.distinguishes) return 1
  const old = report.baseline?.summary
  if (
    s.unknown ||
    !report.tests.length ||
    report.lost.length ||
    old?.regression ||
    old?.unknown ||
    old?.failing
  )
    return 3
  if (expect && (s.distinguishes ? 'different' : 'same') !== expect) return 1
  return expect === 'different' && newer ? 3 : 0
}

export function describeTests(report: TestReport, expect?: string, newer = false) {
  const lines = [
    'Candidate tests on ' +
      report.base.slice(0, 9) +
      ' and checkout · ' +
      report.files.length +
      ' files · twice per side',
  ]
  for (const kind of kinds) {
    if (kind === 'passing') continue
    for (const row of report.tests.filter((t) => t.result === kind)) {
      lines.push(kind.toUpperCase() + '  ' + row.file + ':' + row.line + '  ' + row.name)
      if (row.reason) lines.push('  ' + row.reason.replace(/\s+/g, ' ').slice(0, 280))
    }
  }
  lines.push(kinds.map((k) => report.summary[k] + ' ' + k).join(' · '), ...report.notes)
  lines.push(...priorEvidence(report))
  if (!report.tests.length) lines.push('NO EVIDENCE from checkout tests')
  if (report.unloaded.length && (report.tests.length || report.baseline?.tests.length)) {
    const more = report.unloaded.length - 8
    lines.push(
      "jibe didn't see any test use " +
        report.unloaded.slice(0, 8).join(', ').replace(/[\p{Cc}\p{Cf}]/gu, ' ') +
        (more > 0 ? ' and ' + more + ' more (use --json to see them all)' : '') +
        ', so a pass may not cover ' +
        (report.unloaded.length === 1 ? 'it' : 'them') +
        ". Run the project's own checks, or use jibe try " +
        report.ref +
        ' with a probe you write.',
    )
  }
  if (report.tests.some((t) => t.reason.startsWith('Test run timed out')))
    lines.push('To give the tests more time, use --timeout-ms.')
  if (expect) {
    const exit = testExit(report, expect, newer)
    lines.push('Expected ' + expect + ' · ' + ['met', 'contradicted', 'usage error', 'inconclusive'][exit])
    if (exit === 3 && testExit(report, expect) === 0) lines.push(unproven(report.ref))
  }
  return lines.join('\n')
}
