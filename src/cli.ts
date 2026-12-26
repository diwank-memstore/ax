import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { analyze } from './diff.ts'
import { render } from './render.ts'
import { behind, describeBehind, describeNewer, newerCode } from './behind.ts'
import { commands, help, unknownCommand, wrongArguments } from './commands.ts'
import { withPackages } from './compiler.ts'
import { KnownError, program, Unanswered } from './errors.ts'
import { probeHint } from './hint.ts'
import { nearest } from './nearest-option.ts'
import { misuse, options } from './options.ts'
import { comparable } from './paths.ts'
import { checkCall, checkOutput, checkRepository, checkRevision, checkSource } from './preflight.ts'
import { progress } from './progress.ts'
import { nothingCompared } from './rules.ts'
import type { Report } from './model.ts'

// One plain line and a next step. A stack trace here hides both.
function usage(e: unknown) {
  const { code, message } = e as { code?: string; message: string }
  if (!code?.startsWith('ERR_PARSE_ARGS')) throw e
  const typed = code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && message.match(/'(-[^']*)'/)?.[1]
  const close = typed && nearest(typed.replace(/^-+/, ''), Object.keys(options))
  const said = typed
    ? "Unknown option '" + typed + "'." + (close ? ' Did you mean --' + close + '?' : '')
    : message
  const given = process.argv[2]
  const command = Object.hasOwn(commands, given) ? given + ' --help' : '--help'
  return said + '\nRun ' + program + ' ' + command + ' to see the options.'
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
  try {
    const report = JSON.parse(readFileSync(p, 'utf8'))
    if (Array.isArray(report?.targets)) return report
  } catch {}
  throw new KnownError(
    (existsSync(p) ? "Can't read a saved report from " : 'There is no file at ') +
      p +
      '.\nSave a report with ' +
      program +
      ' diff main --out ../evidence.json.',
  )
}
function output(o: unknown) {
  const body = typeof o === 'string' ? o : JSON.stringify(o, null, 2)
  if (v.out) write(v.out, body + '\n')
  else console.log(body)
}
function write(path: string, body: string) {
  writeFileSync(path, body)
  mention(path)
}
// plugin.json has the version that people install.
function version() {
  return JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8')).version
}
// The next comparison reads a new file in the checkout as part of the change
// under review. Git reports nothing for a path that is ignored or outside.
function mention(path: string) {
  const { status, stdout } = spawnSync('git', ['status', '--porcelain', '--', path], { encoding: 'utf8' })
  if (status !== 0 || !stdout || !comparable(path)) return
  console.error(
    'jibe will count ' +
      path +
      ' as a change to your project. Write it outside the checkout, such as ../' +
      basename(path) +
      ', or add it to .gitignore.',
  )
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
      ' generated · ' +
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
  console.log(d.holes.length + (d.holes.length === 1 ? ' open item' : ' open items'))
  for (const h of d.holes) if (!d.targets.some((t) => t.id === h.id)) console.log(h.id + '  ' + h.message)
}
// What to do about the functions that jibe diff can't run.
function hint(d: Report) {
  // Git gives the real path of the repository, so compare it with a real path.
  const cwd = realpathSync(process.cwd())
  for (const line of probeHint(d.targets, d.ref, cwd, checkRepository(cwd))) console.log(line)
}
// The probe is a file, or whatever arrives on stdin.
function readProbe(path?: string) {
  if (path) {
    const found = existsSync(path)
    if (!found || statSync(path).isDirectory())
      throw new KnownError(
        (found ? path + ' is a folder. ' : 'There is no file at ' + path + '. ') +
          'Give the path to a probe, as in ' +
          program +
          ' try main ../probe.ts.',
      )
    return readFileSync(path, 'utf8')
  }
  if (process.stdin.isTTY)
    console.error(
      'Type a probe, then press Ctrl-D on a new line. Or press Ctrl-C and give a file, as in ' +
        program + ' try main ../probe.ts.',
    )
  return readFileSync(0, 'utf8')
}
async function main() {
  const topic = cmd === 'help' ? args[0] : cmd
  const unknown = unknownCommand(cmd ?? '') ?? unknownCommand(topic ?? '')
  if (unknown) throw new KnownError(unknown)
  if (v.help) return console.log(help(topic))
  const filled = Object.entries(v).flatMap(([name, value]) => (value === '' ? [] : name))
  const wrong = misuse(cmd ?? '', Object.keys(v)) ?? wrongArguments(cmd ?? '', args, filled)
  if (wrong) throw new KnownError(wrong)
  if (cmd === 'help') return console.log(help(topic))
  if (v.version) return console.log(program + ' ' + version())
  if (v.out?.endsWith('.decisions.mdx') || v.html?.endsWith('.decisions.mdx'))
    throw new KnownError('Choose a report path outside the decision files.')
  if (v.html) checkOutput('html', v.html)
  if (v.out) checkOutput('out', v.out, cmd === 'view')
  if (v.ai && cmd === 'answer' && !v.mdx)
    throw new KnownError('Use --ai with jibe ask, jibe slim or jibe answer --mdx.')
  if (cmd && commands[cmd].args.startsWith('<ref>')) checkRevision(process.cwd(), args[0])
  if (cmd === 'slim') {
    const goal = v.goal === '-' ? readFileSync(0, 'utf8') : v.goal
    if (!goal?.trim())
      throw new KnownError('The request is empty. Give its text with --goal, or on stdin with --goal -.')
    const { slim, describeSlim, renderSlim } = await import('./slim.ts')
    const result = await slim(process.cwd(), args[0], goal, !!v.ai)
    if (v.html) write(v.html, renderSlim(result))
    if (v.json || v.out) output(result)
    if (!v.json) console.log(describeSlim(result))
    process.exitCode = result.incomplete ? 3 : 0
    return
  }
  if (cmd === 'view') {
    const { buildBook } = await withPackages(program + ' view', () => import('./book.ts'))
    const built = await buildBook(process.cwd(), v.out || '.jibe/book', !!v.run, !!v['include-source'])
    if (v.out) mention(v.out)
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
  const { checkRecords, describe: showRecords, decisionExit } = await import('./answers.ts')
  // Say first that some differences may be someone else's newer work. jibe diff
  // and jibe ask never compare prose or show tests, so stay quiet about those.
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
  if (v.blind && v.literal) throw new KnownError('Choose --blind or --literal.')
  if (cmd === 'review') {
    if (v.run && v.agent)
      throw new KnownError('Choose --run or --agent. --agent runs the closest tests as well.')
    if (v.agent) {
      const { agentReview, agentExit, describeAgentReview } = await import('./agent-review.ts')
      const result = await agentReview(process.cwd(), args[0], v.goal!)
      checked(result, result.base, agentExit(result), () => console.log(describeAgentReview(result)))
      return
    }
    const { review, reviewExit, describeReview } = await import('./review.ts')
    const result = await review(process.cwd(), args[0], v.goal!, v.run)
    if (v.run)
      return checked(result, result.base, reviewExit(result), () => console.log(describeReview(result)))
    const { body, lines } = named(result, result.base)
    if (v.json || v.out) output(body)
    if (!v.json) console.log([...lines, describeReview(result)].join('\n'))
    process.exitCode = reviewExit(result)
    return
  }
  if (cmd === 'diff' || cmd === 'holes') {
    const d = analyze(process.cwd(), args[0], v.literal ? 'literal' : v.blind ? 'blind' : 'full')
    if (cmd === 'holes') {
      if (v.html) write(v.html, render([d]))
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
    if (v.html) write(v.html, render([d]))
    checked(d, d.base, gap ? 3 : 0, () => {
      print(d)
      if (gap) console.log(gap)
      hint(d)
    }, records)
    return
  }
  if (cmd === 'test' || cmd === 'try') {
    if (v.expect !== undefined && !['same', 'different'].includes(v.expect))
      throw new KnownError("--expect takes same or different, not '" + v.expect + "'.")
    if (cmd === 'test') {
      const ms = Number(v['timeout-ms'] ?? 60_000)
      if (!Number.isSafeInteger(ms) || ms < 1 || ms > 2147483647)
        throw new KnownError("--timeout-ms takes whole milliseconds, not '" + v['timeout-ms'] + "'.")
      const { compareTests, describeTests, testExit } = await import('./compare-tests.ts')
      const result = await compareTests(process.cwd(), args[0], args.slice(1), ms)
      const newer = newerCode(behind(process.cwd(), result.base))
      checked({ ...result, expected: v.expect ?? null }, result.base, testExit(result, v.expect, newer), () =>
        console.log(describeTests(result, v.expect, newer)),
      )
      return
    }
    const { tryBoth, trialExit, describe } = await import('./try.ts')
    const trial = await tryBoth(process.cwd(), args[0], readProbe(args[1]), args[1])
    const newer = newerCode(behind(process.cwd(), trial.base))
    checked({ ...trial, expected: v.expect ?? null }, trial.base, trialExit(trial, v.expect, newer), () =>
      console.log(describe(trial, v.expect, newer)),
    )
    return
  }
  if (cmd === 'ask') {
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
    if (!v.json) {
      console.log([...lines, describe(settled)].join('\n'))
      hint(d)
    }
    process.exitCode = decisionExit(settled) || (review && review.state !== 'pass' ? 3 : 0)
    return
  }
  if (cmd === 'answer') {
    const root = checkRepository(process.cwd())
    const { decide, explicit, save, saveMdx, mdxEntry, exactScope } = await import('./answers.ts')
    if (v.mdx && (!v.expr || v.expr.length !== 1 || !v.want || v.scope !== undefined))
      throw new KnownError('Use --mdx with one --expr and --want. Scope is this call only.')
    const [ref, rule, ...only] = args
    const missing = new Set<string>()
    const decision = () => {
      if ([v.expr, v.property, v.witness, v.free, v.within].some((x) => x !== undefined)) {
        if (args.length !== 1 || v.keep || v.report)
          throw new KnownError('Use jibe answer RULE --expr CALL ... without a Git ref. See jibe answer --help.')
        if (!v.mdx && !v.scope)
          throw new KnownError(
            'Say where the decision applies with --scope, or use --mdx if it covers one exact call.',
          )
        const count = v.expr?.length ?? 1
        if (v.throws !== undefined && count !== 1) throw new KnownError('Use --throws with exactly one call.')
        for (const list of [v.want, v.reject])
          if (list && list.length !== count)
            throw new KnownError('Pair every --expr with its own --want and, if supplied, --reject.')
        const make = (i: number) =>
          explicit(args[0], { ...v, scope: v.mdx ? exactScope : v.scope,
            expr: v.expr?.[i], want: v.want?.[i], reject: v.reject?.[i] })
        const a = make(0)
        for (let i = 1; i < count; i++) a.cases.push(...make(i).cases)
        if (new Set(a.cases.map((c) => JSON.stringify([c.id, c.args]))).size !== a.cases.length)
          throw new KnownError('Duplicate expression. Record each call once.')
        const ids = [...a.cases, ...(a.witness ? [a.witness] : [])].map((c) => c.id)
        if (a.within && a.within !== 'any') ids.push(a.within)
        for (const id of ids) missing.add(checkCall(root, id) ?? '')
        return a
      }
      const see = '\nRun ' + program + ' answer --help to see every form.'
      const goesWith = {
        want: 'expr', reject: 'expr', throws: 'expr', status: 'property', 'witness-want': 'witness',
      } as const
      for (const [name, other] of Object.entries(goesWith))
        if (v[name as keyof typeof goesWith] !== undefined)
          throw new KnownError('--' + name + ' needs --' + other + ' as well.' + see)
      if (!v.keep)
        throw new KnownError(
          rule
            ? 'Say which result the rule wants with --keep before, --keep after or --keep either.' + see
            : "Say which call the rule covers, such as --expr 'cart.ts#fee(4)' --want 0." + see,
        )
      if (!rule) throw new KnownError('With --keep, give a Git ref and then the rule.' + see)
      if (!v.report) checkRevision(process.cwd(), ref)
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
    const caution = () => {
      for (const said of missing)
        if (said) console.error(said + " jibe can't check this decision until there is one.")
    }
    if (v.mdx) {
      const answer = decision()
      const { rule, want } = mdxEntry(answer)
      const { id, args } = answer.cases[0]
      checkSource(root, dirname(id.split('#')[0]))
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
      caution()
      if (v.json || v.out) output({ answer, path, review, saved: true })
      if (!v.json) console.log('Recorded one exact call in ' + path + '. Review it and run jibe ask HEAD.')
      return
    }
    const answer = save(process.cwd(), decision())
    caution()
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
          '\nReview decisions.jsonl and run jibe ask HEAD in a trusted checkout.',
      )
    return
  }
  if (cmd === 'report') return write(v.html!, render(args.map(read)))
  if (cmd === 'bootstrap' || cmd === 'verify') {
    const { bootstrap, fromReport, verify } = await import('./spec.ts')
    if (cmd === 'bootstrap') return output(v.report ? fromReport(read(v.report)) : bootstrap(process.cwd()))
    const result = await verify(process.cwd())
    if (v.json || v.out) output(result)
    else {
      console.log(
        'SPEC.md · ' + result.passing + ' / ' + result.total + ' guarantees have passing linked checks.',
      )
      for (const c of result.results) console.log(c.status.padEnd(13), c.id, c.issue)
    }
    if (!result.ok) process.exitCode = 1
  }
}
main().catch((e) => {
  progress()
  // A bug keeps its type, such as TypeError, so nobody takes it for a mistake of theirs.
  console.error(e instanceof KnownError ? e.message : String(e).slice(0, 700))
  process.exitCode = e instanceof Unanswered ? 3 : 2
})
