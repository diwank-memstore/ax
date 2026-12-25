import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { analyze } from './diff.ts'
import { render } from './render.ts'
import { behind, describeBehind, describeNewer } from './behind.ts'
import { nearest } from './nearest-option.ts'
import { comparable } from './paths.ts'
import { nothingCompared } from './rules.ts'
import type { Report } from './model.ts'

const help = `ax                            show changes and recorded decisions without running code
ax --run [--base main]        trusted checkout only · compare with HEAD by default and replay decisions
ax view [--run]              build the spec book and map. Add --include-source to embed linked code.
ax diff main                  compare a trusted TS checkout with a Git ref
                              This is main as it is now, with any commits you don't have yet.
                              For only your own changes, ax diff "$(git merge-base main HEAD)"
ax diff main --blind          exclude all candidate examples
ax diff main --literal        use only existing baseline inputs
ax diff main --html diff.html --out evidence.json
ax holes main                 list what ax diff left open, as JSON
ax report A.json B.json --html review.html
ax bootstrap                 draft Markdown from tests in this checkout
ax bootstrap --report A.json draft questions from a measured diff
ax try main < probe.ts       run your own probe against both trees and compare its output
ax try main --expect same    say what should happen first, then hear about surprises
ax test main [test files]    compare Node tests on both source trees
ax test main --expect different  require a baseline assertion that passes on the checkout
ax slim main --goal "..."    preview the tracked patch for a draft review
ax slim main --goal "..." --ai  send the request and eligible changes to OpenAI
ax slim main --goal - --ai --html slim.html   read the request from stdin and save a draft
ax review main --goal "..."   send code excerpts to OpenAI Decisions and plan a review
ax review main --goal "..." --run  also run selected local checks on trusted code
ax review main --goal "..." --agent  let a full model write probes, then rerun them locally
ax ask main                  what still needs a decision, and which decisions this breaks
ax ask main --ai             send the first open example to OpenAI for a neutral question
ax answer RULE --mdx --expr 'cart.ts#fee(4)' --want 0 --by NAME --source WHERE
ax answer RULE --expr 'cart.ts#fee(4)' --want 0 --scope standard --by NAME --source WHERE
ax answer RULE --free 'cart.ts#tags' --within 'test/check.ts#sameTags' --scope standard --by NAME --source WHERE
ax answer --help              exact calls, properties, witnesses, approval and what is free to change
ax verify                    verify reviewed behaviors in AX.md against node:test

Use --json for machine output or --out FILE to write JSON (Markdown for bootstrap).
Trusted local source only. Diff executes code. No target package installation.`
const answerHelp = `Record a repo-relative exported function call with JSON arguments. No diff needed.
  ax answer 'Four items ship free' --mdx --expr 'cart.ts#fee(4)' --want 0 --by Owner --source PR-42
--mdx writes one exact JSON return beside the source in *.ax.mdx. Only that call is covered.
Add --ai to send the title, call and expected return to OpenAI for a scope and wording check.
  ax answer 'Four items ship free' --expr 'cart.ts#fee(4)' --want 0 --reject 5 --scope standard --by Owner --source PR-42 --why 'Include the threshold'
  ax answer 'Keep a free route' --property 'test/check.ts#hasFreeRoute()' --witness 'test/check.ts#isFree("ground")' --scope standard --by Owner --source PR-42
For one exceptional outcome use --expr 'cart.ts#fee(-1)' --throws RangeError or --throws any.
Repeat --expr and --want in matching order to group explicitly approved cases.
A property is proposed unless --status approved explicitly cites approval of that check.
Use a pure synchronous export returning true or {holds:boolean,cases:positiveInteger}.
If part of a result is free to change, name the function and say how far it may go:
  ax answer 'Order of tags is arbitrary' --free 'cart.ts#tags' --within 'test/check.ts#sameTags' --scope standard --by Owner --source PR-42
--within names a pure export that takes (before, after, args) and returns true if that change is fine. Use --within any if nobody minds at all.
ax stops asking about the changes it covers and still shows them. It asks if a call goes further, throws or changes its arguments.
A witness defaults to true. Change it with --witness-want JSON. A witness alone records an example only.
Use --why for the rationale. --reject and --want take JSON. These forms run no target code.
Use ax ask HEAD in a trusted checkout to replay. Review ax.answers.jsonl before committing.
Legacy single difference runs both versions: ax answer main RULE --keep after --by NAME --source WHERE`
const options = {
  build: { type: 'boolean' },
  'include-source': { type: 'boolean' },
  ai: { type: 'boolean' },
  mdx: { type: 'boolean' },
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
  base: { type: 'string' },
  expr: { type: 'string', multiple: true },
  want: { type: 'string', multiple: true },
  throws: { type: 'string' },
  reject: { type: 'string', multiple: true },
  why: { type: 'string' },
  scope: { type: 'string' },
  property: { type: 'string' },
  status: { type: 'string' },
  witness: { type: 'string' },
  'witness-want': { type: 'string' },
  free: { type: 'string' },
  within: { type: 'string' },
  keep: { type: 'string' },
  by: { type: 'string' },
  source: { type: 'string' },
  help: { type: 'boolean' },
} as const
// One plain line and a next step. A stack trace here hides both.
function usage(e: unknown) {
  const { code, message } = e as { code?: string; message: string }
  if (!code?.startsWith('ERR_PARSE_ARGS')) throw e
  const typed = code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && message.match(/'(-[^']*)'/)?.[1]
  const close = typed && nearest(typed.replace(/^-+/, ''), Object.keys(options))
  const said = typed
    ? "Unknown option '" + typed + "'." + (close ? ' Did you mean --' + close + '?' : '')
    : message
  const command = process.argv[2] === 'answer' ? 'ax answer --help' : 'ax --help'
  return said + '\nRun ' + command + ' to see the options.'
}
function parse() {
  try {
    return parseArgs({ allowPositionals: true, options })
  } catch (e) {
    console.error(usage(e))
    process.exit(2)
  }
}
const {
  values: v,
  positionals: [cmd, ...args],
} = parse()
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
        '    ' +
          JSON.stringify(hit.args) +
          '  ' +
          hit.before +
          ' → ' +
          hit.after +
          '  [' +
          hit.origin +
          ']',
      )
    if (t.note) console.log('    ' + t.note)
    if (t.newer) console.log('    ' + describeNewer(d.ref, t.newer))
  }
  console.log(d.holes.length + ' open items · adherence unscored')
  for (const h of d.holes) if (!d.targets.some((t) => t.id === h.id)) console.log(h.id + '  ' + h.message)
}
async function main() {
  if (v.help) return console.log(cmd === 'answer' ? answerHelp : help)
  if (v.out?.endsWith('.ax.mdx') || v.html?.endsWith('.ax.mdx'))
    throw Error('Choose a report path outside the decision files.')
  if (v.mdx && cmd !== 'answer') throw Error('Use --mdx with ax answer.')
  if (cmd === 'slim') {
    const goal = v.goal === '-' ? readFileSync(0, 'utf8') : v.goal
    const allowed = ['goal', 'ai', 'json', 'out', 'html']
    if (args.length !== 1 || !goal?.trim() || Object.keys(v).some((k) => !allowed.includes(k)))
      throw Error('Use ax slim <ref> --goal "original request" [--ai] [--json] [--out FILE] [--html FILE]')
    const { slim, describeSlim, renderSlim } = await import('./slim.ts')
    const result = await slim(process.cwd(), args[0], goal, !!v.ai)
    if (v.html) writeFileSync(v.html, renderSlim(result))
    if (v.json || v.out) output(result)
    if (!v.json) console.log(describeSlim(result))
    process.exitCode = result.incomplete ? 3 : 0
    return
  }
  if (v.ai && cmd !== 'ask' && !v.mdx) throw Error('Use --ai with ax ask, ax slim or ax answer --mdx.')
  if (v['include-source'] && cmd !== 'view') throw Error('Use --include-source with ax view.')
  if (v.build && cmd !== 'view') throw Error('Use --build with ax view.')
  if (cmd === 'view') {
    if (args.length || Object.keys(v).some((k) => !['build', 'run', 'out', 'json', 'include-source'].includes(k)))
      throw Error('Use ax view [--build] [--run] [--include-source] [--out folder] [--json]')
    const { buildBook } = await import('./book.ts')
    const built = await buildBook(process.cwd(), v.out || '.ax/book', !!v.run, !!v['include-source'])
    console.log(v.json ? JSON.stringify(built) : built.message)
    process.exitCode = built.exit
    return
  }
  if (!cmd) {
    const { status } = await import('./status.ts')
    const r = status(process.cwd(), v.base ?? 'HEAD', !!v.run)
    if (v.json || v.out) output(r.data)
    if (!v.json) console.log(r.text)
    process.exitCode = r.exit
    return
  }
  if (v.base) throw Error('Use --base with plain ax. Subcommands take a positional revision.')
  const { checkRecords, describe: showRecords, decisionExit } = await import('./answers.ts')
  // Say first that some differences may be someone else's newer work. ax diff
  // and ax ask never compare prose or show tests, so stay quiet about those.
  function named<T extends object>(result: T, base: string) {
    const b = behind(process.cwd(), base)
    const files = ['diff', 'holes', 'ask'].includes(cmd) ? b?.files.filter(comparable) : b?.files
    return { body: b ? { ...result, behind: b } : result, lines: describeBehind(args[0], b, files) }
  }
  // Preserve machine output when no records are present. Never let an
  // unrelated passing probe override a broken or uncheckable decision.
  function checked<T extends object>(result: T, base: string, exit: number, text: () => void,
    records = checkRecords(process.cwd(), base)) {
    const { body, lines } = named(result, base)
    const present =
      records.kept.length ||
      records.unchecked.length ||
      records.broken.length ||
      records.edited.length ||
      records.proposed.length ||
      records.stale.length ||
      records.free.length ||
      records.gaps.length
    if (v.json || v.out) output(present ? { ...body, decisions: records } : body)
    if (!v.json) {
      for (const line of lines) console.log(line)
      const failed = records.broken.length || records.edited.length
      if (failed) console.log(showRecords(records))
      text()
      if (present && !failed) console.log(showRecords(records))
    }
    const status = decisionExit(records)
    process.exitCode = status === 1 || exit === 1 ? 1 : status || exit
  }
  if (v.blind && v.literal) throw Error('Choose one input mode.')
  if (cmd === 'review') {
    if (args.length !== 1 || !v.goal) throw Error('Use ax review <ref> --goal "..." [--run | --agent]')
    if (v.agent) {
      const { agentReview, agentExit, describeAgentReview } = await import('./agent-review.ts')
      const result = await agentReview(process.cwd(), args[0], v.goal)
      checked(result, result.base, agentExit(result), () => console.log(describeAgentReview(result)))
      return
    }
    const { review, reviewExit, describeReview } = await import('./review.ts')
    const result = await review(process.cwd(), args[0], v.goal, v.run)
    if (v.run)
      return checked(result, result.base, reviewExit(result), () => console.log(describeReview(result)))
    const { body, lines } = named(result, result.base)
    if (v.json || v.out) output(body)
    if (!v.json) console.log([...lines, describeReview(result)].join('\n'))
    process.exitCode = reviewExit(result)
    return
  }
  if (cmd === 'diff' || cmd === 'holes') {
    if (args.length !== 1) throw Error(help)
    const d = analyze(process.cwd(), args[0], v.literal ? 'literal' : v.blind ? 'blind' : 'full')
    if (cmd === 'holes') {
      if (v.html) writeFileSync(v.html, render([d]))
      // The list goes to stdout as plain JSON, so a caution belongs on stderr.
      for (const line of named(d, d.base).lines) console.error(line)
      return output(d.holes)
    }
    const records = checkRecords(process.cwd(), d.base)
    let gap = nothingCompared(d.files, d.summary, args[0])
    if (gap && (records.kept.length || records.broken.length)) {
      const message = 'No comparable calls discovered. Saved decisions ran separately.'
      d.notes = d.notes.map((note) => note === gap ? message : note)
      gap = message
    }
    if (v.html) writeFileSync(v.html, render([d]))
    checked(d, d.base, gap ? 3 : 0, () => {
      print(d)
      if (gap) console.log(gap)
    }, records)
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
      checked({ ...result, expected: v.expect ?? null }, result.base, testExit(result, v.expect), () =>
        console.log(describeTests(result, v.expect)),
      )
      return
    }
    if (args.length !== 1) throw Error(help)
    const { tryBoth, describe } = await import('./try.ts')
    const trial = await tryBoth(process.cwd(), args[0], readFileSync(0, 'utf8'))
    const exit = trial.verdict === 'no evidence' ? 3 : v.expect && v.expect !== trial.verdict ? 1 : 0
    checked({ ...trial, expected: v.expect ?? null }, trial.base, exit, () =>
      console.log(describe(trial, v.expect)),
    )
    return
  }
  if (cmd === 'ask') {
    if (args.length !== 1) throw Error(help)
    const { settle, describe } = await import('./answers.ts')
    const d = analyze(process.cwd(), args[0])
    const settled = settle(process.cwd(), d)
    const first = settled.questions[0]
    const review = v.ai && first
      ? await (await import('./intent.ts')).inspect({ target: first.exports[0], ...first.example })
      : undefined
    const { body, lines } = named(review ? { ...settled, review } : settled, d.base)
    if (review?.state === 'pass') lines.push('DRAFT  ' + review.question)
    else if (review) console.error('AI review ' + review.state + '. ' + review.reason)
    if (v.json || v.out) output(body)
    if (!v.json) console.log([...lines, describe(settled)].join('\n'))
    process.exitCode = decisionExit(settled) || (review && review.state !== 'pass' ? 3 : 0)
    return
  }
  if (cmd === 'answer') {
    const { decide, explicit, save, saveMdx, mdxEntry, exactScope } = await import('./answers.ts')
    if (v.mdx && (!v.expr || v.expr.length !== 1 || !v.want || v.scope !== undefined))
      throw Error('Use --mdx with one --expr and --want. Scope is this call only.')
    const [ref, rule, ...only] = args
    const decision = () => {
      if ([v.expr, v.property, v.witness, v.free, v.within].some((x) => x !== undefined)) {
        if (args.length !== 1 || v.keep || v.report)
          throw Error('Use ax answer RULE --expr CALL ... without a Git ref. See ax answer --help.')
        const count = v.expr?.length ?? 1
        if (v.throws !== undefined && count !== 1) throw Error('Use --throws with exactly one call.')
        for (const list of [v.want, v.reject])
          if (list && list.length !== count)
            throw Error('Pair every --expr with its own --want and, if supplied, --reject.')
        const make = (i: number) =>
          explicit(args[0], { ...v, scope: v.mdx ? exactScope : v.scope,
            expr: v.expr?.[i], want: v.want?.[i], reject: v.reject?.[i] })
        const a = make(0)
        for (let i = 1; i < count; i++) a.cases.push(...make(i).cases)
        if (new Set(a.cases.map((c) => JSON.stringify([c.id, c.args]))).size !== a.cases.length)
          throw Error('Duplicate expression. Record each call once.')
        return a
      }
      if (
        !ref ||
        !rule ||
        !v.keep ||
        v.status ||
        v.throws !== undefined ||
        v.want ||
        v.reject ||
        v['witness-want']
      )
        throw Error(answerHelp)
      const report = v.report ? read(v.report) : analyze(process.cwd(), ref)
      // Keeping "after" could save the value a teammate just replaced.
      for (const line of describeBehind(ref, report.behind, report.behind?.files.filter(comparable)))
        console.error(line)
      return {
        ...decide(report, { rule, only, keep: v.keep, by: v.by, source: v.source }),
        scope: v.scope,
        why: v.why,
      }
    }
    if (v.mdx) {
      const answer = decision()
      const { rule, want } = mdxEntry(answer)
      const { id, args } = answer.cases[0]
      const review = v.ai
        ? await (await import('./intent.ts')).inspect({ target: id, args, expected: JSON.parse(want), rule })
        : undefined
      if (review && review.state !== 'pass') {
        console.error('AI review ' + review.state + '. ' + review.reason + ' No decision written.')
        if (v.json || v.out) output({ review, saved: false })
        process.exitCode = 3
        return
      }
      const path = saveMdx(process.cwd(), answer)
      if (v.json || v.out) output({ answer, path, review, saved: true })
      if (!v.json) console.log('Recorded one exact call in ' + path + '. Review it and run ax ask HEAD.')
      return
    }
    const answer = save(process.cwd(), decision())
    if (v.json || v.out) output(answer)
    if (!v.json)
      console.log(
        'Recorded ' +
          (answer.property ??
            (answer.free ? 'free to change' : answer.cases.length ? 'exact call' : 'witness only')) +
          ' · ' +
          answer.rule +
          ' · ' +
          (answer.scope ?? 'exact call') +
          '\n' +
          (answer.free
            ? answer.free + ' within ' + answer.within
            : JSON.stringify({ cases: answer.cases, witness: answer.witness })) +
          '\nReview ax.answers.jsonl and run ax ask HEAD in a trusted checkout.',
      )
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
