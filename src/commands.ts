import { program } from './errors.ts'
import { nearest } from './nearest-option.ts'
import type { options } from './options.ts'

// The help, the suggestions and the usage errors all come from this table.
type Option = keyof typeof options
type Flag = readonly [`--${Option}` | `--${Option} ${string}`, string]
type Command = {
  // <this> and --this are required, [this] is optional, and ... allows several.
  args: string
  needs?: string // what the first argument is, for a message
  also?: string // the same for an optional second one
  about: string
  note?: string // also in the overview
  options: readonly Flag[]
  examples: readonly string[] // what to type after the command
  more?: string
}

const json: Flag = ['--json', 'print JSON']
const out: Flag = ['--out FILE', 'write the JSON to FILE']
const inputs: Flag[] = [
  ['--literal', 'use only calls that the ref already has'],
  ['--blind', 'leave out examples that are new in your checkout'],
]
const page = (what: string): Flag => ['--html FILE', 'save ' + what + ' as a web page']
const goal = (what: string): Flag => ['--goal TEXT', what]
const ref = 'a Git ref'
const free = 'Make shipping free for four items'

export const commands: Record<string, Command> = {
  '': {
    args: '',
    about: 'show changes and recorded decisions without running code',
    note: 'Add --run in a trusted checkout to compare calls and replay decisions.',
    options: [
      ['--run', 'compare calls and replay decisions, which runs your code'],
      ['--base REF', 'compare with REF instead of HEAD'],
      json,
      out,
      ['--version', 'print the version'],
    ],
    examples: ['', '--base main', '--run --base main'],
  },
  view: {
    args: '',
    about: 'build the spec book and map from SPEC.mdx and saved decisions',
    options: [
      ['--run', 'also replay decisions and run linked tests on trusted code'],
      ['--include-source', 'embed the linked code'],
      ['--json', 'print the counts and the path as JSON'],
      ['--out FOLDER', 'use FOLDER instead of .jibe/book'],
    ],
    examples: ['', '--run --include-source', '--out ../book'],
  },
  diff: {
    args: '<ref>',
    needs: ref,
    about: 'compare a trusted TypeScript checkout with a Git ref',
    note:
      "This is main as it is now, with any commits you don't have yet.\n" +
      `For only your own changes, use ${program} diff main... with the three dots.`,
    options: [...inputs, page('the comparison'), json, out],
    examples: ['main', 'main...', 'main --html ../diff.html --out ../evidence.json'],
  },
  holes: {
    args: '<ref>',
    needs: ref,
    about: `list what ${program} diff left open, as JSON`,
    options: [...inputs, page('the comparison'), ['--json', 'print JSON, which is the default'], out],
    examples: ['main', 'main --out ../holes.json'],
  },
  report: {
    args: '<report.json...> --html FILE',
    needs: `a report saved by ${program} diff`,
    about: 'turn saved reports into one web page without running code',
    options: [page('the reports')],
    examples: ['../evidence.json --html ../review.html'],
  },
  bootstrap: {
    args: '',
    about: 'draft Markdown from tests in this checkout',
    options: [
      ['--report FILE', `draft questions from a report saved by ${program} diff`],
      ['--out FILE', 'write the Markdown to FILE'],
    ],
    examples: ['', '--out ../draft.md', '--report ../evidence.json --out ../questions.md'],
  },
  try: {
    args: '<ref> [probe.ts]',
    needs: ref,
    also: 'one probe file',
    about: 'run your own probe against both trees and compare its output',
    note: 'Without a file, it reads the probe from stdin.',
    options: [
      ['--expect same|different', 'say what should happen first, then hear about surprises'],
      json,
      out,
    ],
    examples: ['main ../probe.ts', 'main --expect same < ../probe.ts'],
  },
  test: {
    args: '<ref> [test files...]',
    needs: ref,
    about: 'compare Node tests on both source trees',
    options: [
      ['--expect same|different', 'with different, some assertion must fail on the ref and pass here'],
      ['--timeout-ms MS', 'time for each suite run, 60000 by default'],
      json,
      out,
    ],
    examples: ['main', 'main test/api.test.ts --expect different'],
  },
  slim: {
    args: '<ref> --goal TEXT',
    needs: ref,
    about: 'preview the tracked patch for a draft review',
    note: 'Nothing leaves your computer unless you add --ai.',
    options: [
      goal('the original request, or - to read it from stdin'),
      ['--ai', 'send the request and eligible changes to OpenAI'],
      page('the draft'),
      json,
      out,
    ],
    examples: [`main --goal "${free}"`, 'main --goal - --ai --html ../slim.html < request.txt'],
  },
  review: {
    args: '<ref> --goal TEXT',
    needs: ref,
    about: 'send code excerpts to OpenAI Decisions and plan a review',
    options: [
      goal('what the change should do, in 1 to 1200 characters'),
      ['--run', 'also run the selected local checks on trusted code'],
      ['--agent', 'let a full model write probes, then rerun them locally'],
      json,
      out,
    ],
    examples: [`main --goal "${free}"`, `main --goal "${free}" --run`],
  },
  ask: {
    args: '<ref>',
    needs: ref,
    about: 'show what still needs a decision and which decisions this breaks',
    options: [['--ai', 'send the first open example to OpenAI for a neutral question'], json, out],
    examples: ['main', 'main --ai'],
  },
  answer: {
    // The older form with a ref takes more arguments, so the command counts them.
    args: '<rule> --by NAME --source WHERE ...',
    needs: 'a rule',
    about: 'record what a call should return, who decided it and where',
    options: [
      ['--mdx', 'write one exact call beside the source'],
      ['--ai', 'with --mdx, send the call to OpenAI for a wording check'],
      ['--expr CALL', "the call, such as 'cart.ts#fee(4)'"],
      ['--want JSON', 'what it should return'],
      ['--throws NAME', 'the error it should throw, or any'],
      ['--reject JSON', 'an answer that would be wrong'],
      ['--property CALL', 'a check that should return true'],
      ['--status proposed|approved', 'whether someone approved that check'],
      ['--witness CALL', 'an example of the property'],
      ['--witness-want JSON', 'what the example should return, true by default'],
      ['--free EXPORT', 'a function whose result may change'],
      ['--within EXPORT|any', 'how far it may change'],
      ['--keep before|after|either', 'which side of a measured difference to keep'],
      ['--report FILE', `with --keep, use a report saved by ${program} diff`],
      ['--scope TEXT', 'where the decision applies'],
      ['--why TEXT', 'the reason'],
      ['--by NAME', 'who decided'],
      ['--source WHERE', 'where they decided it'],
      json,
      out,
    ],
    examples: ["'Four items ship free' --mdx --expr 'cart.ts#fee(4)' --want 0 --by Owner --source PR-42"],
    more: `Record a repo-relative exported function call with JSON arguments. No diff needed.
--mdx writes one exact JSON return beside the source in *.decisions.mdx. Only that call is covered.
Add --ai to send the title, call and expected return to OpenAI for a scope and wording check.
  jibe answer 'Four items ship free' --expr 'cart.ts#fee(4)' --want 0 --reject 5 --scope standard --by Owner --source PR-42 --why 'Include the threshold'
  jibe answer 'Keep a free route' --property 'test/check.ts#hasFreeRoute()' --witness 'test/check.ts#isFree("ground")' --scope standard --by Owner --source PR-42
For one exceptional outcome use --expr 'cart.ts#fee(-1)' --throws RangeError or --throws any.
Repeat --expr and --want in matching order to group explicitly approved cases.
A property is proposed unless --status approved explicitly cites approval of that check.
Use a pure synchronous export returning true or {holds:boolean,cases:positiveInteger}.
If part of a result is free to change, name the function and say how far it may go:
  jibe answer 'Order of tags is arbitrary' --free 'cart.ts#tags' --within 'test/check.ts#sameTags' --scope standard --by Owner --source PR-42
--within names a pure export that takes (before, after, args) and returns true if that change is fine. Use --within any if nobody minds at all.
jibe stops asking about the changes it covers and still shows them. It asks if a call goes further, throws or changes its arguments.
A witness defaults to true. Change it with --witness-want JSON. A witness alone records an example only.
Use --why for the rationale. --reject and --want take JSON. These forms run no target code.
Use jibe ask HEAD in a trusted checkout to replay. Review decisions.jsonl before committing.
Legacy single difference runs both versions: jibe answer main RULE --keep after --by NAME --source WHERE`,
  },
  verify: {
    args: '',
    about: 'verify reviewed behaviors in SPEC.md against node:test',
    options: [json, out],
    examples: ['', '--json'],
  },
  help: {
    args: '[command]',
    needs: 'one command',
    about: 'show the options and examples for one command',
    options: [],
    examples: ['diff'],
  },
}

const typed = (...words: string[]) => [program, ...words].filter(Boolean).join(' ')
// Line up the second column. A long first one gets a line of its own.
function rows(list: readonly (readonly [string, string])[], width: number) {
  const gap = '\n' + ' '.repeat(width)
  return list.map(
    ([left, right]) =>
      (left.length + 2 > width ? left + gap : left.padEnd(width)) + right.replaceAll('\n', gap),
  )
}
const listed = (flags: readonly Flag[]) => {
  const width = Math.max(...flags.map(([flag]) => flag.length)) + 4
  return rows(flags.map(([flag, text]) => ['  ' + flag, text]), width)
}

function overview() {
  return [
    ...rows(
      Object.entries(commands).map(([cmd, { args, about, note }]) => [
        typed(cmd, args.replace('<ref>', 'main')),
        about + (note ? '\n' + note : ''),
      ]),
      30,
    ),
    '',
    `Options for ${program} on its own`,
    ...listed(commands[''].options),
    '',
    `Run ${typed('diff', '--help')} for the options and examples of one command.`,
    'main can be any branch, tag or commit.',
    'Use --json for machine output or --out FILE to write JSON (Markdown for bootstrap).',
    'Trusted local source only. Diff executes code. No target package installation.',
    'Exit codes are 0 done, 1 contradiction, 2 usage error, 3 missing evidence.',
  ].join('\n')
}

export function help(cmd = '') {
  if (!cmd) return overview()
  const { args, about, note, options, examples, more } = commands[cmd]
  return [
    typed(cmd, args),
    about[0].toUpperCase() + about.slice(1) + '.',
    ...(note ? [note] : []),
    ...(options.length ? ['', 'Options', ...listed(options)] : []),
    '',
    'Examples',
    ...examples.map((example) => '  ' + typed(cmd, example)),
    ...(more ? ['', more] : []),
  ].join('\n')
}

// One or two lines that name what was typed and what to type next. Undefined
// if the command has what it needs.
export function unknownCommand(cmd: string) {
  if (Object.hasOwn(commands, cmd)) return
  const close = nearest(cmd, Object.keys(commands).filter(Boolean))
  return (
    `${program} has no command called '${cmd}'.` +
    (close ? ` Did you mean ${typed(close)}?` : '') +
    `\nRun ${typed('--help')} to see the commands.`
  )
}

export function wrongArguments(cmd: string, given: string[], filled: string[]) {
  const { args, needs = '', also, examples } = commands[cmd]
  const required = args.match(/<\w/g)?.length ?? 0
  const most = args.includes('...') ? Infinity : required + (args.match(/\[/g)?.length ?? 0)
  const more = `\nRun ${typed(cmd, '--help')} to see how it works.`
  if (given.length > most)
    return (
      typed(cmd) +
      (needs ? ` takes ${needs}${also ? ` and ${also}, and nothing after them.` : ' and nothing after it.'}` : ' takes no arguments.') +
      ` Leave out '${given[most]}'.` +
      more
    )
  const flags = args.match(/--[\w-]+/g) ?? []
  const wanted = flags.filter((flag) => !filled.includes(flag.slice(2)))
  if (given.length < required) wanted.unshift(needs)
  if (!wanted.length) return
  const list = new Intl.ListFormat('en').format(wanted)
  return `${typed(cmd)} needs ${list}. For example, ${typed(cmd, examples[0])}${more}`
}
