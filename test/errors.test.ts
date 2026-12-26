import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import { commands, help, unknownCommand, wrongArguments } from '../src/commands.ts'
import { decisionClient } from '../src/decisions.ts'
import { inspect } from '../src/intent.ts'
import { misuse, options } from '../src/options.ts'
import { review } from '../src/review.ts'
import { describeSlim, renderSlim, slim } from '../src/slim.ts'
import { cli, price, repo, shop, type Result } from './repo.ts'

// A mistake gets one or two plain lines on stderr and exits 2.
function plain(r: Result, args: string[], said: RegExp) {
  const typed = 'jibe ' + args.join(' ')
  assert.equal(r.code, 2, typed)
  assert.equal(r.out, '', typed)
  assert.match(r.err, said, typed)
  assert.ok(r.err.trimEnd().split('\n').length <= 2, typed + ' says too much:\n' + r.err)
  assert.doesNotMatch(r.err, /Error|Command failed|fatal|ENOENT|EISDIR|\n\s+at /, typed)
}
type Case = [args: string[], said: RegExp]
async function mistakes(jibe: (args: string[]) => Promise<Result>, cases: Case[]) {
  // A few at a time. Other test files measure how long a call takes.
  for (let i = 0; i < cases.length; i += 6) {
    const some = cases.slice(i, i + 6)
    const results = await Promise.all(some.map(([args]) => jibe(args)))
    for (const [j, r] of results.entries()) plain(r, ...some[j])
  }
}

test('A mistyped or incomplete command names what is wrong and what to type', async (t) => {
  const { jibe } = repo(t, shop)
  const who = ['--by', 'Owner', '--source', 'PR-1']
  const call = ['--expr', 'src/price.ts#price(1)', '--want', '2']
  await mistakes(jibe, [
    [['dif', 'main'], /^jibe has no command called 'dif'\. Did you mean jibe diff\?\nRun jibe --help/],
    [['dif', '--help'], /Did you mean jibe diff\?/],
    [['help', 'dif'], /Did you mean jibe diff\?/],
    [['tset', 'main'], /Did you mean jibe test\?/],
    [['publish'], /^jibe has no command called 'publish'\.\nRun jibe --help/],
    [['constructor'], /^jibe has no command called 'constructor'\./],
    [['diff'], /^jibe diff needs a Git ref\. For example, jibe diff main\nRun jibe diff --help/],
    [['diff', 'mian...'], /called 'mian' here\. Did you mean main\.\.\.\?/],
    [['diff', 'main..work'], /takes one revision and not 'main\.\.work'\.\nUse main\.\.\. for only your/],
    [['test', 'main...work'], /takes one revision and not 'main\.\.\.work'/],
    [['diff', 'main', 'work'], /^jibe diff takes a Git ref and nothing after it\. Leave out 'work'\./],
    [['slim', 'main'], /^jibe slim needs --goal\. For example, jibe slim main --goal "/],
    [['review'], /^jibe review needs a Git ref and --goal\./],
    [['slim', 'main', '--goal', '-'], /^The request is empty\./],
    [['report', 'x.json'], /^jibe report needs --html\./],
    [['report', '--html', 'x.html'], /^jibe report needs a report saved by jibe diff\./],
    [['report', 'x.json', '--html', 'x.html'], /^There is no file at x\.json\.\nSave a report with jibe diff/],
    [['report', 'package.json', '--html', 'x.html'], /^Can't read a saved report from package\.json\./],
    [['answer'], /^jibe answer needs a rule, --by,? and --source\. For example, jibe answer '/],
    [['answer', 'Rule', ...call], /^jibe answer needs --by and --source\./],
    [['answer', 'Rule', ...who], /^Say which call the rule covers, such as --expr/],
    [['answer', 'main', 'Rule', ...who], /^Say which result the rule wants with --keep/],
    [['answer', 'Rule', '--want', '2', ...who], /^--want needs --expr/],
    [['answer', 'Rule', ...call, ...who], /--scope, or use --mdx/],
    [['answer', 'Rule', ...who, '--mdx', '--want', '2', '--expr', 'src/price.ts#price(x)'], /as JSON/],
    [
      ['answer', 'Rule', ...who, '--mdx', '--want', '2', '--expr', 'lib/price.ts#price(1)'],
      /^There is no lib\/price\.ts .* Did you mean src\/price\.ts\?\n/,
    ],
    [
      ['answer', 'Rule', ...who, '--scope', 'all', '--want', '2', '--expr', 'src/price.ts#prise(1)'],
      /^src\/price\.ts has no function called prise\. Did you mean price\?\nTo record .* create it first/,
    ],
    [
      ['answer', 'Rule', ...who, '--scope', 'all', '--want', 'two', '--expr', 'src/price.ts#price(1)'],
      /^Can't read 'two' as JSON\./,
    ],
    [
      ['answer', 'Rule', ...who, '--scope', 'all', '--want', '2', '--expr', 'price(1)'],
      /^Can't read the call 'price\(1\)'\. Write it as FILE#FUNCTION/,
    ],
    [['try', 'main', 'nope.ts'], /^There is no file at nope\.ts\./],
    [['try', 'main', 'src'], /^src is a folder\./],
    [['try', 'main', 'a.ts', 'b.ts'], /one probe file, and nothing after them\. Leave out 'b\.ts'\./],
    [['try', 'main', '--expect', 'equal'], /not 'equal'/],
  ])
})

test('Every command has its own help, and its examples would run', async (t) => {
  const { jibe } = repo(t, shop)
  const [flag, short, word, answer, all, same] = await Promise.all(
    [['diff', '--help'], ['diff', '-h'], ['help', 'diff'], ['answer', '--help'], ['--help'], ['help']].map(
      (args) => jibe(args),
    ),
  )
  for (const r of [flag, short, word, answer, all, same]) {
    assert.equal(r.code, 0)
    assert.equal(r.err, '')
  }
  assert.match(flag.out, /^jibe diff <ref>\n/)
  assert.match(flag.out, /--literal/)
  assert.doesNotMatch(flag.out, /jibe slim|--goal/)
  assert.equal(short.out, flag.out)
  assert.equal(word.out, flag.out)
  assert.match(answer.out, /--witness-want JSON/)
  assert.match(all.out, /^jibe slim main/m)
  assert.equal(same.out, all.out)
  for (const [cmd, { examples }] of Object.entries(commands)) {
    assert.ok(help(cmd).startsWith(('jibe ' + cmd).trim()), cmd)
    assert.ok(cmd === '' || all.out.includes('\njibe ' + cmd), cmd)
    for (const example of examples) {
      const words = example.replace(/ < .*/, '').match(/"[^"]*"|'[^']*'|\S+/g) ?? []
      const args = words.map((w) => w.replace(/^(["'])(.*)\1$/, '$2'))
      const { values, positionals } = parseArgs({ allowPositionals: true, options, args })
      const given = Object.keys(values)
      const wrong = misuse(cmd, given) ?? wrongArguments(cmd, positionals, given)
      assert.equal(wrong, undefined, cmd + ' ' + example)
    }
  }
  assert.equal(unknownCommand('diff'), undefined)
})

test('The version matches the plugin', async (t) => {
  const { jibe } = repo(t, shop)
  const read = (file: string) => JSON.parse(readFileSync(join(import.meta.dirname, '..', file), 'utf8'))
  const { version } = read('plugin.json')
  assert.equal(read('package.json').version, version)
  assert.deepEqual(await jibe(['--version']), { code: 0, out: 'jibe ' + version + '\n', err: '' })
})

test('A ref that Git cannot find gets a suggestion, and a missing repository a reason', async (t) => {
  const { cwd, git, jibe } = repo(t, shop)
  const near = /^Git can't find .* called 'mian' here\. Did you mean main\?\nRun git branch --all/
  const wanted = ['--by', 'Owner', '--source', 'PR-1', '--keep', 'after']
  await mistakes(jibe, [
    [['diff', 'mian'], near],
    [['holes', 'mian'], near],
    [['ask', 'mian'], near],
    [['try', 'mian'], near],
    [['test', 'mian'], near],
    [['slim', 'mian', '--goal', 'Raise prices'], near],
    [['review', 'mian', '--goal', 'Raise prices'], near],
    [['answer', 'mian', 'Rule', ...wanted], near],
    [['--base', 'mian'], near],
    [['diff', 'elsewhere'], /called 'elsewhere' here\.\nRun git branch/],
  ])
  const at = (folder: string) => (args: string[]) => jibe(args, '', join(dirname(cwd), folder))
  mkdirSync(join(cwd, '../plain'))
  const outside = /^This folder isn't in a Git repository, and jibe needs one\.\n/
  await mistakes(at('plain'), [
    [['diff', 'main'], outside],
    [['slim', 'main', '--goal', 'Raise prices'], outside],
    [['answer', 'Rule', '--mdx', '--expr', 'a.ts#f(1)', '--want', '1', ...wanted.slice(0, 4)], outside],
  ])
  git('init', '-qb', 'main', '../fresh')
  await mistakes(at('fresh'), [[['diff', 'main'], /^This branch has no commits yet\./]])
  // A clone of another branch has origin/main and no main.
  git('branch', 'work')
  git('clone', '-qb', 'work', '.', '../clone')
  await mistakes(at('clone'), [[['diff', 'main'], /Did you mean origin\/main\?/]])
})

// Runs the real CLI with a stand-in for OpenAI. Each call adds a line to calls.txt.
const key = 'sk-FAKE-QQQQ-WXYZ'
const partial = /FAKE|QQQQ|WXYZ/
function model(cwd: string, status: number) {
  const dir = dirname(cwd)
  const calls = join(dir, 'calls.txt')
  const stub = join(dir, 'stub.mjs')
  const message = 'Incorrect API key provided: ' + key.slice(0, 9) + '****' + key.slice(-4)
  writeFileSync(
    stub,
    `import { appendFileSync } from 'node:fs'
globalThis.fetch = async () => {
  appendFileSync(${JSON.stringify(calls)}, 'call\\n')
  return Response.json({ error: { message: ${JSON.stringify(message)} } }, { status: ${status} })
}
`,
  )
  const run = (args: string[]): Result => {
    const r = spawnSync(process.execPath, ['--import', stub, cli, ...args], {
      cwd,
      env: { ...process.env, OPENAI_API_KEY: key },
      input: '',
      encoding: 'utf8',
    })
    return { code: r.status, out: r.stdout, err: r.stderr }
  }
  return { run, called: () => existsSync(calls) }
}

test('A report path that cannot work stops the command before it runs or pays for anything', async (t) => {
  const { cwd, put, jibe } = repo(t, shop)
  put('src/price.ts', price(2))
  const { run, called } = model(cwd, 503)
  const ran = join(cwd, '../ran.txt')
  const probe = `import { writeFileSync } from 'node:fs'\nwriteFileSync(${JSON.stringify(ran)}, 'yes')`
  const record = ['answer', 'Two', '--mdx', '--expr', 'src/price.ts#price(1)', '--want', '3']
  const missing = /^Can't write --(?:out|html) no\/such\/r\.\w+\. There is no folder no\/such\.\nCreate it/
  await mistakes((args) => jibe(args, probe), [
    [['try', 'main', '--out', 'no/such/r.json'], missing],
    [['diff', 'main', '--html', 'no/such/r.html'], missing],
    [[...record, '--by', 'Owner', '--source', 'PR-1', '--out', 'no/such/r.json'], missing],
    [['diff', 'main', '--out', 'src'], /^--out src is a folder\./],
    [['diff', 'main', '--out', 'package.json/r.json'], /There is no folder package\.json\./],
    [['view', '--out', 'package.json'], /^--out package\.json is a file\./],
    [['view', '--out', 'package.json/book'], /There is no folder /],
    [['diff', 'main', '--out', 'src/price.decisions.mdx'], /outside the decision files/],
  ])
  assert.ok(!existsSync(ran), 'the probe never ran')
  assert.ok(!existsSync(join(cwd, 'src/price.decisions.mdx')), 'no decision was saved')
  const args = ['slim', 'main', '--goal', 'Raise prices', '--ai', '--html', 'no/such/r.html']
  plain(run(args), args, missing)
  assert.ok(!called(), 'nothing was sent')

  // Checking leaves the file alone. A good run still replaces it.
  const report = join(cwd, '../report.json')
  writeFileSync(report, 'earlier')
  assert.equal((await jibe(['diff', 'mian', '--out', report])).code, 2)
  assert.equal(readFileSync(report, 'utf8'), 'earlier')
  assert.equal((await jibe(['diff', 'main', '--out', join(cwd, '../new.json'), '--expect', 'same'])).code, 2)
  assert.ok(!existsSync(join(cwd, '../new.json')))
  assert.equal((await jibe(['diff', 'main', '--out', report])).code, 0)
  assert.equal(JSON.parse(readFileSync(report, 'utf8')).summary.changed, 1)
})

test('jibe verify says which file is missing', async (t) => {
  const { put, jibe } = repo(t, shop)
  const draft = /^There is no SPEC\.md in this folder.*\nGo to .* jibe bootstrap --out SPEC\.md\./
  await mistakes(jibe, [[['verify'], draft]])
  put('SPEC.md', '<!-- spec:reviewed -->\n### `fee`\n\nOne.\n\n- Anchor `a.ts#b`\n- Check `a.test.ts` · `b`\n')
  await mistakes(jibe, [[['verify'], /^There is no spec\.lock beside SPEC\.md\./]])
})

test('A bug in jibe keeps its type', (t) => {
  const { cwd } = repo(t, shop)
  const planted = 'data:text/javascript,process.cwd = () => { throw TypeError("planted") }'
  const args = ['--import', planted, cli, 'diff', 'main']
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' })
  assert.equal(r.status, 2)
  assert.equal(r.stderr, 'TypeError: planted\n')
})

const claim = { target: 'src/price.ts#price', args: [1], expected: 2, rule: 'One costs two' }
const failures: [name: string, request: typeof fetch, said: RegExp][] = [
  ...(
    [
      [401, /rejected the key in OPENAI_API_KEY \(HTTP 401\)\. Check that it is current/],
      [403, /rejected the key in OPENAI_API_KEY \(HTTP 403\)/],
      [429, /rate limit or quota \(HTTP 429\)\. Wait/],
      [500, /OpenAI is unavailable \(HTTP 500\)\. Try again later/],
      [404, /refused the request \(HTTP 404\)\. Check that your account can use /],
    ] as const
  ).map(([status, said]): [string, typeof fetch, RegExp] => [
    'HTTP ' + status,
    async () => Response.json({ error: { message: 'Incorrect API key provided: ' + key } }, { status }),
    said,
  ]),
  [
    'no connection',
    async () => {
      throw TypeError('fetch failed for ' + key)
    },
    /Could not reach OpenAI/,
  ],
  ['text that is not JSON', async () => new Response('<p>' + key), /answer that jibe couldn't use/],
  ['an empty object', async () => Response.json({}), /answer that jibe couldn't use/],
]

test('A 429 says whether to wait or to check the billing', async () => {
  const said = async (error: object) => {
    const request = async () => Response.json({ error: { message: key, ...error } }, { status: 429 })
    const held = await inspect(claim, key, request)
    return 'reason' in held ? held.reason : ''
  }
  const wait = await said({ type: 'requests', code: 'rate_limit_exceeded' })
  const pay = await said({ type: 'insufficient_quota', code: 'credit_balance_exhausted' })
  assert.match(wait, /limiting how fast you can send requests \(HTTP 429\)\. Wait a minute/)
  assert.match(pay, /out of credit or has reached a spending limit \(HTTP 429\)\. Check its billing/)
  assert.doesNotMatch(wait + pay, partial)
})

test('Each model command says why OpenAI failed, and never repeats the key', async (t) => {
  const { cwd, put } = repo(t, shop)
  put('src/price.ts', price(2))
  const problem = (e: Error) => e.message
  for (const [name, request, said] of failures) {
    const draft = await slim(cwd, 'main', 'Raise prices', true, key, request)
    const held = await inspect(claim, key, request)
    const decide = decisionClient(key, request)
    const planned = await review(cwd, 'main', 'Raise prices', false, decide).then(() => 'planned', problem)
    assert.equal(draft.incomplete, true, name)
    assert.equal(held.state, 'unavailable', name)
    assert.match(draft.warnings.join('\n'), said, 'slim, ' + name)
    assert.match('reason' in held ? held.reason : '', said, 'answer, ' + name)
    assert.match(planned, said, 'review, ' + name)
    // One failure stops several steps. Say why once.
    assert.equal(draft.warnings.filter((w) => said.test(w)).length, 1, name)
    for (const text of [JSON.stringify([draft, held]), describeSlim(draft), renderSlim(draft), planned])
      assert.doesNotMatch(text, partial, name)
  }
})

test('A slow answer is a timeout, and a key with a space in it is never sent', async (t) => {
  const never = async () => assert.fail('unexpected request')
  const spaced = await inspect(claim, 'sk-FAKE QQQQ', never)
  assert.match(JSON.stringify(spaced), /OPENAI_API_KEY contains a space/)
  assert.doesNotMatch(JSON.stringify(spaced), partial)
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort())
  const late = await inspect(claim, key, async (_, init) => {
    init?.signal?.throwIfAborted()
    return new Response()
  })
  assert.match(JSON.stringify(late), /timed out after 30 seconds/)
})

test('A rejected key keeps each exit code and stays out of the output and the reports', (t) => {
  const { cwd, put } = repo(t, shop)
  put('src/price.ts', price(2))
  const { run, called } = model(cwd, 401)
  const page = join(cwd, '../slim.html')
  const record = ['answer', 'Two', '--mdx', '--expr', 'src/price.ts#price(1)', '--want', '3']
  for (const [args, code] of [
    [['slim', 'main', '--goal', 'Raise prices', '--ai', '--html', page], 3],
    [['slim', 'main', '--goal', 'Raise prices', '--ai', '--json'], 3],
    [['ask', 'main', '--ai'], 3],
    [['ask', 'main', '--ai', '--json'], 3],
    [[...record, '--by', 'Owner', '--source', 'PR-1', '--ai', '--json'], 3],
    [['review', 'main', '--goal', 'Raise prices'], 3],
  ] as [string[], number][]) {
    const r = run(args)
    assert.equal(r.code, code, args.join(' '))
    assert.match(r.out + r.err, /rejected the key in OPENAI_API_KEY \(HTTP 401\)/, args.join(' '))
    assert.doesNotMatch(r.out + r.err, partial, args.join(' '))
    assert.doesNotMatch(r.err, /^Error/m, args.join(' '))
  }
  assert.ok(called())
  assert.doesNotMatch(readFileSync(page, 'utf8'), partial)
  assert.ok(!existsSync(join(cwd, 'src/price.decisions.mdx')), 'no decision was saved')
})
