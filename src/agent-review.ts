import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { explore, findCodex, type Exploration } from './agent.ts'
import { compareTests, priorEvidence, testExit, type TestReport } from './compare-tests.ts'
import { KnownError } from './errors.ts'
import { snapshot } from './git.ts'
import { eligible } from './navigation.ts'
import { deletedNote, requiredTests, testCap } from './review.ts'

export type AgentReview = {
  ref: string
  base: string
  head: string
  goal: string
  tests: { file: string; reason: string }[]
  unrun: string[]
  deleted: string[]
  unchecked: string[] // changed files that no completed check covers
  test?: TestReport
  agent?: Exploration
  warnings: string[]
}

// Existing tests and new probes answer different questions, so both run. The
// tests are chosen by imports, never by the model.
export async function agentReview(
  cwd: string,
  ref: string,
  goal: string,
  options: Parameters<typeof explore>[4] = {},
): Promise<AgentReview> {
  if (!goal?.trim() || goal.length > 1200) throw new KnownError('Provide --goal with 1 to 1200 characters.')
  findCodex(options.env)
  const tree = snapshot(cwd, ref)
  const changed = tree.files.filter(eligible)
  if (!changed.length) throw new KnownError('No eligible changed code or test files for review.')
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' }).trimEnd()
  const { reasons, sources, unreached, deleted } = requiredTests(tree)
  const required = [...reasons].map(([file, reason]) => ({ file, reason }))
  const tests = required.slice(0, testCap)
  const paths = [...tests.map((t) => t.file), ...deleted.slice(0, testCap - tests.length)].map((f) =>
    join(root, f),
  )
  const [test, agent] = await Promise.allSettled([
    paths.length ? compareTests(root, tree.base, paths) : undefined,
    explore(root, tree.base, goal, changed, options),
  ])
  const unrun = required.slice(testCap).map((t) => t.file)
  const warnings: string[] = []
  if (tree.files.length > changed.length)
    warnings.push(tree.files.length - changed.length + ' changed files were not named to the model.')
  if (unrun.length) warnings.push(unrun.length + ' required test files exceed the limit of ' + testCap + '.')
  if (deleted.length) warnings.push(deletedNote(deleted))
  for (const [name, r] of Object.entries({ Tests: test, Agent: agent }))
    if (r.status === 'rejected')
      warnings.push(name + ' did not finish. ' + String(r.reason?.message ?? r.reason))
  // A test covers a file by importing it. Unrelated tests that ran as a
  // fallback do not. An observation covers a file by loading it.
  const checks = agent.status === 'fulfilled' ? [...agent.value.findings, ...agent.value.held] : []
  const loaded = new Set(checks.filter((c) => c.check.verdict === 'confirmed').flatMap((c) => c.check.loaded))
  const imported =
    test.status === 'fulfilled' && test.value ? sources.filter((f) => !unreached.includes(f)) : []
  const unchecked = sources.filter((f) => !imported.includes(f) && !loaded.has(f))
  if (unchecked.length)
    warnings.push(
      'Nothing here checked ' +
        unchecked.slice(0, 8).join(', ') +
        (unchecked.length > 8 ? ' and ' + (unchecked.length - 8) + ' more' : '') +
        '.',
    )
  return {
    ref,
    base: tree.base,
    head: tree.head,
    goal,
    tests,
    unrun,
    deleted,
    unchecked,
    test: test.status === 'fulfilled' ? test.value : undefined,
    agent: agent.status === 'fulfilled' ? agent.value : undefined,
    warnings,
  }
}

type Finding = Exploration['findings'][number]
const differs = ({ check }: Pick<Finding, 'check'>) => check.saw.before !== check.saw.after
const confirmed = (f: Finding) => f.check.verdict === 'confirmed' && differs(f)
const real = (f: Finding) => f.caller !== 'contrived'

// Exit 1 needs a failed test, or a confirmed claim that breaks the goal. Exit 0
// needs a completed check of every changed file and nothing left open. A claim
// its own observation did not bear out is open, whichever way it pointed.
export function agentExit(r: AgentReview) {
  const status = r.test ? testExit(r.test) : r.tests.length ? 3 : 0
  if (status === 1) return 1
  if (r.agent?.findings.some((f) => f.goal === 'breaks' && real(f) && confirmed(f))) return 1
  if (status || !r.agent || r.unrun.length || r.deleted.length || r.unchecked.length) return 3
  const { findings, held, gaps } = r.agent
  if (!r.test && !findings.some(confirmed) && !held.some((h) => h.check.verdict === 'confirmed')) return 3
  if (gaps.length || findings.some((f) => real(f) && !confirmed(f)) || held.some(differs)) return 3
  return 0
}

// Model text reaches a terminal. Drop control characters that could move the
// cursor or recolor earlier lines.
const plain = (s: string, max = 400) => s.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').slice(0, max)

export function describeAgentReview(r: AgentReview) {
  const lines = ['Review against ' + r.base.slice(0, 9) + ' · required tests and model-written probes']
  if (r.test) {
    const s = Object.entries(r.test.summary).filter(([, n]) => n)
    lines.push(
      'Tests · ' +
        r.tests.length +
        ' files · ' +
        (s.map(([k, n]) => n + ' ' + k).join(' · ') || 'no tests ran'),
    )
    lines.push(...priorEvidence(r.test))
    for (const t of r.test.tests)
      if (t.result === 'regression' || t.result === 'failing' || t.result === 'unknown')
        lines.push('  ' + t.result.toUpperCase() + '  ' + t.file + ':' + t.line + '  ' + t.name)
  }
  if (r.agent) {
    const { findings, held, gaps, withheld, model, tokens, seconds } = r.agent
    const kept = held.filter((h) => h.check.verdict === 'confirmed')
    lines.push(
      'Probes · ' +
        findings.filter(confirmed).length +
        ' of ' +
        findings.length +
        ' claims confirmed · ' +
        kept.length +
        ' of ' +
        held.length +
        ' checks held · ' +
        [model.name, model.effort, model.tier, seconds + 's', tokens + ' tokens'].join(' · '),
    )
    const order = (f: Finding) => (confirmed(f) ? 0 : 4) + (f.goal === 'breaks' ? 0 : 1) + (real(f) ? 0 : 2)
    // Lead with what ran. The model's sentence about it was not checked.
    const shown = new Set<string>()
    for (const f of [...findings].sort((a, b) => order(a) - order(b))) {
      const label = real(f)
        ? { breaks: 'BREAKS GOAL', fits: 'FITS GOAL', unclear: 'UNCLEAR' }[f.goal]
        : 'CONTRIVED'
      lines.push(...outcome(confirmed(f) ? label : 'NOT CONFIRMED', f), '    model says  ' + plain(f.claim))
      if (!real(f)) continue
      lines.push('    who  ' + plain(f.who))
      const steps = f.setup.split('\n').filter((l) => l.trim() && !l.startsWith('import '))
      if (!steps.length) continue
      if (shown.has(f.setup)) lines.push('    setup  as above')
      else lines.push('    setup', ...steps.slice(0, 8).map((l) => '      ' + plain(l, 200)))
      shown.add(f.setup)
    }
    for (const h of held)
      if (h.check.verdict === 'confirmed')
        lines.push('  HELD  ' + plain(h.expression, 200) + '  ' + plain(h.before, 120))
      else lines.push(...outcome('NOT CONFIRMED', h))
    if (gaps.length) lines.push('Open, according to the model')
    for (const g of gaps) lines.push('  ' + plain(g, 600))
    if (withheld.length) lines.push('Withheld from the model · ' + withheld.slice(0, 12).join(', '))
  }
  lines.push(...r.warnings.map((w) => plain(w, 600)))
  if (agentExit(r) === 3) lines.push('Inconclusive. This is not a pass.')
  if (r.agent?.findings.length) lines.push('Use --json for each probe. Rerun one with jibe try ' + r.ref + '.')
  return lines.join('\n')
}

function outcome(label: string, o: Omit<Exploration['held'][number], 'setup'>) {
  const { check, before, after } = o
  const head = '  ' + label + '  ' + plain(o.expression, 200)
  if (check.verdict === 'no evidence') return [head, '    ' + plain(check.why)]
  // Show long values from just before the point where they part.
  const pair = (b: string, a: string) => {
    if (b.length + a.length < 80) return plain(b) + ' → ' + plain(a)
    let i = 0
    while (i < b.length && b[i] === a[i]) i++
    const from = Math.max(b.length, a.length) > 300 ? Math.max(0, i - 100) : 0
    const clip = (s: string) => (from ? '… ' : '') + plain(s.slice(from), 300)
    return '\n      - ' + clip(b) + '\n      + ' + clip(a)
  }
  if (check.verdict === 'confirmed') return [head + '  ' + pair(before, after)]
  const { saw } = check
  return [head, '    claimed   ' + pair(before, after), '    observed  ' + pair(saw.before, saw.after)]
}
