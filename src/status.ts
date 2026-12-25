import { execFileSync } from 'node:child_process'
import { analyze } from './diff.ts'
import { describe, expression, load, settle, decisionExit } from './answers.ts'
import { testEntry } from './compare-tests.ts'
import { behind, describeBehind } from './behind.ts'
import { checkRevision } from './preflight.ts'

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const limited = (items: string[], n = 5) =>
  items.length <= n ? items : [...items.slice(0, n), '… ' + (items.length - n) + ' more · use --json']
const clean = (s: string) => s.replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 280)

// Orientation must work before the first commit and must not load target code.
export function status(cwd: string, ref: string, run: boolean) {
  let root: string
  try {
    root = git(cwd, 'rev-parse', '--show-toplevel').trimEnd()
  } catch {
    return {
      data: { ran: false },
      text: 'jibe compares TypeScript behavior and remembers decisions. Open a Git checkout to start. See jibe --help.',
      exit: run ? 3 : 0,
    }
  }
  let base: string
  try {
    base = git(root, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim()
  } catch {
    if (ref !== 'HEAD') checkRevision(root, ref) // It knows what to suggest.
    return {
      data: { ran: false, base: null },
      text: 'No first commit yet. Run local tests, then make a first commit before comparing revisions. See jibe --help.',
      exit: run ? 3 : 0,
    }
  }
  const { now, edited } = load(root, base)
  const files = [
    ...new Set(
      [
        ...git(
          root,
          'diff',
          '--no-textconv',
          '--no-ext-diff',
          '--name-only',
          '--no-renames',
          '-z',
          base,
          '--',
        ).split('\0'),
        ...git(root, 'ls-files', '-o', '--exclude-standard', '-z').split('\0'),
      ].filter(Boolean),
    ),
  ].sort()
  const tests = git(root, 'ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(testEntry)
  const next = tests.length ? 'jibe test ' + ref : 'write a probe for jibe try ' + ref + ' < probe.ts'
  const lines = [
    'jibe · ' +
      ref +
      ' ' +
      base.slice(0, 9) +
      ' · ' +
      files.length +
      ' changed files · ' +
      tests.length +
      ' test files · ' +
      now.length +
      ' decision records',
  ]
  const newer = behind(root, base)
  lines.push(...describeBehind(ref, newer))
  lines.push(...limited(files).map((f) => '  ' + f))
  if (!run) {
    if (edited.length) lines.push('EDITS A DECISION  ' + edited.map((a) => a.rule).join(', '))
    lines.push(
      ...limited(
        now.map((a) => {
          const c = a.cases[0] ?? a.witness
          return (
            (a.property?.toUpperCase() ??
              (a.cases.length ? 'EXACT' : a.free ? 'FREE TO CHANGE' : 'EXAMPLE ONLY')) +
            '  ' +
            a.rule +
            ' · ' +
            (a.scope ?? 'exact calls') +
            ' · ' +
            a.by +
            ' · ' +
            a.source +
            ' · ' +
            (c
              ? expression(c) + ' → ' + (c.want ?? 'either') + (c.or === undefined ? '' : ' or ' + c.or)
              : a.free + ' within ' + a.within) +
            (a.cases.length > 1 ? ' + ' + (a.cases.length - 1) + ' more' : '')
          )
        }),
      ),
    )
    lines.push(
      'Not run. In a trusted checkout use jibe --run' +
        (ref === 'HEAD' ? '' : ' --base ' + ref) +
        ' to compare calls and replay decisions.',
    )
    lines.push('Next  ' + next + ' · jibe answer --help to record an approved decision')
    return {
      data: { ran: false, ref, base, behind: newer, files, tests, decisions: now, edited },
      text: lines.map(clean).join('\n'),
      exit: edited.length ? 1 : 0,
    }
  }
  const diff = analyze(cwd, base)
  const checks = settle(cwd, diff)
  const s = diff.summary
  lines.push(
    s.differences +
      ' differences in ' +
      (s.attempts - s.inconclusive) +
      ' comparable calls · ' +
      s.inconclusive +
      ' inconclusive · tests not run',
  )
  lines.push(
    checks.broken.length +
      ' broken · ' +
      checks.edited.length +
      ' edited · ' +
      (checks.gaps.length + checks.unchecked.length) +
      ' unchecked · ' +
      checks.questions.length +
      ' open groups',
  )
  lines.push(...limited(describe(checks).split('\n'), 12))
  if (!s.attempts && files.length) lines.push('No changed calls compared.')
  if (s.unknown || checks.gaps.length || files.length)
    lines.push('Next  ' + next + ' · jibe try ' + ref + ' < probe.ts for a caller')
  if (checks.questions.length) lines.push('Check scope and source before recording. See jibe answer --help.')
  return {
    data: { ran: true, ref, base, behind: newer, files, tests, decisions: now, checks, summary: s },
    text: lines.map(clean).join('\n'),
    exit: decisionExit(checks),
  }
}
