import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { explore, findCodex, type Exploration } from './agent.ts'
import { compareTests, testExit, type TestReport } from './compare-tests.ts'
import { snapshot } from './git.ts'
import { eligible } from './navigation.ts'
import { requiredTests, testCap } from './review.ts'
import { describe } from './try.ts'

export type AgentReview = {
  ref: string
  base: string
  head: string
  goal: string
  tests: { file: string; reason: string }[]
  unrun: string[]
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
  if (!goal?.trim() || goal.length > 1200) throw Error('Provide --goal with 1 to 1200 characters.')
  findCodex(options.env)
  const tree = snapshot(cwd, ref)
  const changed = tree.files.filter(eligible)
  if (!changed.length) throw Error('No eligible changed code or test files for review.')
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' }).trimEnd()
  const required = [...requiredTests(tree)].map(([file, reason]) => ({ file, reason }))
  const tests = required.slice(0, testCap)
  const paths = tests.map((t) => join(root, t.file))
  const [test, agent] = await Promise.allSettled([
    paths.length ? compareTests(root, tree.base, paths) : undefined,
    explore(root, tree.base, goal, changed, options),
  ])
  const unrun = required.slice(testCap).map((t) => t.file)
  const warnings: string[] = []
  if (tree.files.length > changed.length)
    warnings.push(tree.files.length - changed.length + ' changed files were not named to the model.')
  if (unrun.length) warnings.push(unrun.length + ' required test files exceed the limit of ' + testCap + '.')
  if (!tests.length) warnings.push('No existing test reaches this change.')
  for (const [name, r] of Object.entries({ Tests: test, Agent: agent }))
    if (r.status === 'rejected')
      warnings.push(name + ' did not finish. ' + String(r.reason?.message ?? r.reason))
  return {
    ref,
    base: tree.base,
    head: tree.head,
    goal,
    tests,
    unrun,
    test: test.status === 'fulfilled' ? test.value : undefined,
    agent: agent.status === 'fulfilled' ? agent.value : undefined,
    warnings,
  }
}

type Finding = Exploration['findings'][number]
const reproduced = (f: Finding) => f.trial.verdict === 'different' || f.trial.verdict === 'one side failed'
const alarming = (f: Finding) => f.goal === 'breaks' && f.caller !== 'contrived'

// A claim counts only after its probe reproduced here. A claim that did not
// reproduce is missing evidence, never a pass.
export function agentExit(r: AgentReview) {
  const status = r.test ? testExit(r.test) : r.tests.length ? 3 : 0
  const alarms = r.agent?.findings.filter(alarming) ?? []
  if (status === 1 || alarms.some(reproduced)) return 1
  if (status || !r.agent || r.unrun.length || alarms.some((f) => f.trial.verdict === 'no evidence')) return 3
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
    for (const t of r.test.tests)
      if (t.result === 'regression' || t.result === 'failing' || t.result === 'unknown')
        lines.push('  ' + t.result.toUpperCase() + '  ' + t.file + ':' + t.line + '  ' + t.name)
  }
  if (r.agent) {
    const { findings, gaps, withheld, model, tokens, seconds } = r.agent
    lines.push(
      'Probes · ' +
        findings.filter(reproduced).length +
        ' of ' +
        findings.length +
        ' claims reproduced · ' +
        [model.name, model.effort, model.tier, seconds + 's', tokens + ' tokens'].join(' · '),
    )
    const order = (f: Finding) =>
      (reproduced(f) ? 0 : 4) + (alarming(f) ? 0 : 1) + (f.caller === 'contrived' ? 1 : 0)
    for (const f of [...findings].sort((a, b) => order(a) - order(b))) {
      const label =
        f.caller === 'contrived'
          ? 'CONTRIVED'
          : { breaks: 'BREAKS GOAL', fits: 'FITS GOAL', unclear: 'UNCLEAR' }[f.goal]
      lines.push('  ' + (reproduced(f) ? label : 'NOT REPRODUCED') + '  ' + plain(f.claim))
      if (f.caller === 'contrived') continue
      lines.push('    who  ' + plain(f.who))
      const body = describe({ ref: r.ref, base: r.base, probe: f.probe, notes: [], ...f.trial })
      for (const line of body.split('\n').slice(1, 14)) lines.push('    ' + plain(line, 300))
    }
    if (gaps.length) lines.push('Read but not run by the model')
    for (const g of gaps) lines.push('  ' + plain(g, 600))
    if (withheld.length) lines.push('Withheld from the model · ' + withheld.slice(0, 12).join(', '))
  }
  lines.push(...r.warnings.map((w) => plain(w, 600)))
  if (r.agent?.findings.some(reproduced))
    lines.push('Use --json for each probe. Rerun one with ax try ' + r.ref + '.')
  return lines.join('\n')
}
