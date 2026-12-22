import { cpSync, lstatSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { withCopies } from './copies.ts'
import { testPath, usable } from './paths.ts'
import { runTests, type Case } from './test-runner.ts'

// An entry point is narrower than the set of files a test may depend on.
export function testEntry(file: string) {
  return (
    usable(file) &&
    (/(?:\.(?:test|spec)|^test)\.[cm]?[jt]s$/i.test(file) ||
      (testPath(file) && /\/test\.[cm]?[jt]s$/i.test(file)))
  )
}
const overlay = (file: string) => testPath(file) || testEntry(file)
const kinds = ['distinguishes', 'regression', 'passing', 'failing', 'unknown'] as const
type Outcome = (typeof kinds)[number]
type Pair = Pick<Case, 'file' | 'line' | 'column' | 'name'> & {
  result: Outcome
  before: Case[]
  after: Case[]
  reason: string
}
export type TestReport = {
  ref: string
  base: string
  files: string[]
  notes: string[]
  tests: Pair[]
  summary: Record<Outcome, number>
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
            runs.flat().find((r) => r.status === 'unknown')?.reason || 'Missing or duplicate test in one run',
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
  return withCopies(cwd, ref, overlay, async ({ base, root, files, before, after, hook, notes }) => {
    const candidates = files.filter(testEntry).sort()
    const selected = paths.length
      ? [
          ...new Set(
            paths.map((path) => {
              const file = relative(root, resolve(cwd, path))
              if (!candidates.includes(file)) throw Error('Expected a candidate Node test file: ' + path)
              return file
            }),
          ),
        ]
      : candidates
    const summary = { distinguishes: 0, regression: 0, passing: 0, failing: 0, unknown: 0 }
    const tests: Pair[] = []
    if (!selected.length)
      notes.push('No candidate Node test files. Use *.test.ts, *.spec.ts or test.ts (or JS equivalents).')
    else {
      for (const file of selected)
        if (!lstatSync(join(after, file)).isFile()) throw Error('Expected a regular test file: ' + file)
      // Prepare repeat copies before any test can write into its own tree.
      const repeat = (tree: string) => {
        const other = tree + '-repeat'
        cpSync(tree, other, { recursive: true, verbatimSymlinks: true })
        return other
      }
      const b2 = repeat(before),
        a2 = repeat(after)
      const run = (tree: string) => runTests(tree, selected, hook, timeoutMs)
      const [b, a] = await Promise.all([run(before), run(after)])
      const [bb, aa] = await Promise.all([run(b2), run(a2)])
      tests.push(...pairTests([b, bb, a, aa]))
      for (const t of tests) summary[t.result]++
    }
    return { ref, base, files: selected, notes, tests, summary }
  })
}

export function testExit(report: TestReport, expect?: string) {
  const s = report.summary
  if (s.regression || s.failing) return 1
  if (s.unknown || !report.tests.length) return 3
  if (expect && (s.distinguishes ? 'different' : 'same') !== expect) return 1
  return 0
}

export function describeTests(report: TestReport, expect?: string) {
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
  if (!report.tests.length) lines.push('NO EVIDENCE')
  if (expect)
    lines.push(
      'Expected ' +
        expect +
        ' · ' +
        ['met', 'contradicted', 'usage error', 'inconclusive'][testExit(report, expect)],
    )
  return lines.join('\n')
}
