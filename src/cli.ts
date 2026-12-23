import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { analyze } from './diff.ts'
import { render } from './render.ts'
import type { Report } from './model.ts'

const help = `ax diff main                  compare a trusted TS checkout with a Git ref
ax diff main --blind          exclude all candidate examples
ax diff main --literal        use only existing baseline inputs
ax diff main --html diff.html --out evidence.json
ax report A.json B.json --html review.html
ax bootstrap                 draft Markdown from tests in this checkout
ax bootstrap --report A.json draft questions from a measured diff
ax try main < probe.ts       run your own probe against both trees and compare its output
ax try main --expect same    say what should happen first, then hear about surprises
ax test main [test files]    run the checkout's Node tests against both source trees
ax test main --expect different  require a baseline assertion that passes on the checkout
ax review main --goal "..."   send code excerpts to OpenAI Decisions and plan a review
ax review main --goal "..." --run  also run selected local checks on trusted code
ax review main --goal "..." --agent  let a full model write probes, then rerun them locally
ax ask main                  what still needs a decision, and which decisions this breaks
ax answer main RULE --keep after --by NAME --source WHERE
ax verify                    verify reviewed behaviors in AX.md against node:test

Use --json for machine output or --out FILE to write JSON (Markdown for bootstrap).
Trusted local source only. Diff executes code. No target package installation.`
const {
  values: v,
  positionals: [cmd, ...args],
} = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: 'boolean' },
    literal: { type: 'boolean' },
    blind: { type: 'boolean' },
    html: { type: 'string' },
    out: { type: 'string' },
    report: { type: 'string' },
    expect: { type: 'string' },
    'timeout-ms': { type: 'string' },
    goal: { type: 'string' },
    run: { type: 'boolean' },
    agent: { type: 'boolean' },
    keep: { type: 'string' },
    by: { type: 'string' },
    source: { type: 'string' },
    help: { type: 'boolean' },
  },
})
function read(p: string): Report {
  return JSON.parse(readFileSync(p, 'utf8'))
}
function output(o: unknown) {
  const body = typeof o === 'string' ? o : JSON.stringify(o, null, 2)
  if (v.out) writeFileSync(v.out, body + '\n')
  else console.log(body)
}
function print(d: Report) {
  const s = d.summary
  console.log(
    d.repo +
      '   ' +
      d.base.slice(0, 9) +
      ' → ' +
      d.head.slice(0, 9) +
      (d.head.includes(' +') ? ' + working tree' : ''),
  )
  console.log(d.title)
  console.log(
    'Changed ' +
      s.changed +
      ' of ' +
      s.sampled +
      ' sampled exports · ' +
      s.unknown +
      ' unknown · ' +
      s.differences +
      '/' +
      (s.attempts - s.inconclusive) +
      ' comparable inputs differ · ' +
      s.inconclusive +
      ' inconclusive',
  )
  console.log(
    'Inputs  ' +
      s.baseline +
      ' baseline · ' +
      s.generated +
      ' variations · ' +
      s.candidate +
      ' candidate only',
  )
  for (const t of d.targets) {
    const hit = t.samples.find((s) => s.result === 'different')
    console.log('  ' + t.status.padEnd(20) + t.id + '   ' + t.samples.length + ' attempts')
    if (hit)
      console.log(
        '    ' + JSON.stringify(hit.args) + '  ' + hit.before + ' → ' + hit.after + '  [' + hit.origin + ']',
      )
    if (t.note) console.log('    ' + t.note)
  }
  console.log(d.holes.length + ' open items · adherence unscored')
  for (const h of d.holes) if (!d.targets.some((t) => t.id === h.id)) console.log(h.id + '  ' + h.message)
}
async function main() {
  if (v.help || !cmd) return console.log(help)
  if (v.blind && v.literal) throw Error('Choose one input mode.')
  if (cmd === 'review') {
    if (args.length !== 1 || !v.goal) throw Error('Use ax review <ref> --goal "..." [--run | --agent]')
    if (v.agent) {
      const { agentReview, agentExit, describeAgentReview } = await import('./agent-review.ts')
      const result = await agentReview(process.cwd(), args[0], v.goal)
      if (v.json || v.out) output(result)
      if (!v.json) console.log(describeAgentReview(result))
      process.exitCode = agentExit(result)
      return
    }
    const { review, reviewExit, describeReview } = await import('./review.ts')
    const result = await review(process.cwd(), args[0], v.goal, v.run)
    if (v.json || v.out) output(result)
    if (!v.json) console.log(describeReview(result))
    process.exitCode = reviewExit(result)
    return
  }
  if (cmd === 'diff' || cmd === 'holes') {
    if (args.length !== 1) throw Error(help)
    const d = analyze(process.cwd(), args[0], v.literal ? 'literal' : v.blind ? 'blind' : 'full')
    if (v.html) writeFileSync(v.html, render([d]))
    if (cmd === 'holes') return output(d.holes)
    if (v.json || v.out) output(d)
    if (!v.json) print(d)
    return
  }
  if (cmd === 'test' || cmd === 'try') {
    if (!args.length) throw Error(help)
    if (v.expect !== undefined && !['same', 'different'].includes(v.expect))
      throw Error('Expect same or different.')
    if (cmd === 'test') {
      const ms = Number(v['timeout-ms'] ?? 60_000)
      if (!Number.isSafeInteger(ms) || ms < 1 || ms > 2147483647) throw Error('Invalid --timeout-ms')
      const { compareTests, describeTests, testExit } = await import('./compare-tests.ts')
      const result = await compareTests(process.cwd(), args[0], args.slice(1), ms)
      if (v.json || v.out) output({ ...result, expected: v.expect ?? null })
      if (!v.json) console.log(describeTests(result, v.expect))
      process.exitCode = testExit(result, v.expect)
      return
    }
    if (args.length !== 1) throw Error(help)
    const { tryBoth, describe } = await import('./try.ts')
    const trial = await tryBoth(process.cwd(), args[0], readFileSync(0, 'utf8'))
    if (v.json || v.out) output({ ...trial, expected: v.expect ?? null })
    if (!v.json) console.log(describe(trial, v.expect))
    // Missing evidence and a surprise both need attention. Neither may look like success.
    if (trial.verdict === 'no evidence') process.exitCode = 3
    else if (v.expect && v.expect !== trial.verdict) process.exitCode = 1
    return
  }
  if (cmd === 'ask') {
    if (args.length !== 1) throw Error(help)
    const { settle, describe } = await import('./answers.ts')
    const settled = settle(process.cwd(), analyze(process.cwd(), args[0]))
    if (v.json || v.out) output(settled)
    if (!v.json) console.log(describe(settled))
    if (settled.broken.length || settled.edited.length) process.exitCode = 1
    else if (settled.blind || settled.unchecked.length) process.exitCode = 3
    return
  }
  if (cmd === 'answer') {
    const [ref, rule, ...only] = args
    if (!ref || !rule) throw Error(help)
    const { decide, save } = await import('./answers.ts')
    const report = v.report ? read(v.report) : analyze(process.cwd(), ref)
    const answer = decide(report, { rule, only, keep: v.keep || '', by: v.by, source: v.source })
    save(process.cwd(), answer)
    console.log('Recorded ' + answer.cases.length + ' calls under: ' + rule)
    return
  }
  if (cmd === 'report' && v.html && args.length) {
    writeFileSync(v.html, render(args.map(read)))
    return
  }
  if (cmd === 'bootstrap' || cmd === 'verify') {
    const { bootstrap, fromReport, verify } = await import('./spec.ts')
    if (cmd === 'bootstrap') return output(v.report ? fromReport(read(v.report)) : bootstrap(process.cwd()))
    const result = await verify(process.cwd())
    if (v.json || v.out) output(result)
    else {
      console.log(
        'AX.md · ' + result.passing + ' / ' + result.total + ' guarantees have passing linked checks.',
      )
      for (const c of result.results) console.log(c.status.padEnd(13), c.id, c.issue)
    }
    if (!result.ok) process.exitCode = 1
    return
  }
  throw Error(help)
}
main().catch((e) => {
  console.error(String(e).slice(0, 700))
  process.exitCode = 2
})
