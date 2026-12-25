import test from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { commands, help } from '../src/commands.ts'
import { misuse, options, uses } from '../src/options.ts'
import { cli, price, repo, shop, type Result } from './repo.ts'

test('A diff that compared nothing exits 3 and says so', async (t) => {
  const { put, commit, jibe } = repo(t, {
    ...shop,
    'src/total.ts': 'export const total = (o: { a: number }) => o.a\n',
    'src/clock.ts': 'export const clock = (n: number) => n\n',
    'test/clock.test.ts': "import { clock } from '../src/clock.ts'\nclock(1)\n",
  })
  const nothing = /^Nothing was compared, so this is not a pass\..*/m
  const run = async (code: number, why: string) => {
    const [text, json] = await Promise.all([jibe(['diff', 'HEAD']), jibe(['diff', 'HEAD', '--json'])])
    assert.equal(text.code, code, why)
    assert.equal(json.code, code, why + ', as JSON')
    const said = text.out.match(nothing)?.[0]
    assert.equal(!!said, code === 3, why)
    // Someone reading only the JSON needs the reason too.
    assert.equal(JSON.parse(json.out).notes.includes(said), code === 3, why)
    return said
  }
  await run(0, 'a clean checkout has nothing to compare')
  put('README.md', 'New prices\n')
  put('test/shop.test.ts', shop['test/shop.test.ts'] + '// note\n')
  await run(0, 'neither do prose and tests')
  put('src/total.ts', 'export const total = (o: { a: number }) => o.a + 1\n')
  assert.match((await run(3, 'a changed export without a usable call'))!, /src\/total\.ts/)
  put('src/price.ts', price(2))
  await run(0, 'one comparison is evidence, even with a gap beside it')
  commit({})
  put('src/clock.ts', 'export const clock = (n: number) => n + Date.now()\n')
  await run(3, 'a call was tried and could not be compared')
  commit({})
  put('src/extra.ts', 'export const extra = () => 1\n')
  await run(3, 'a new export has no earlier version')
  commit({})
  put('package.json', '{"type":"module","version":"2.0.0"}\n')
  assert.match((await run(3, 'a changed file that jibe diff cannot replay'))!, /package\.json/)
})

test('A mistyped option is a usage error with a way forward', async (t) => {
  const { jibe } = repo(t, shop)
  const wrong = (r: Result, ...args: string[]) => {
    // A trace holds paths that vary, so leave it out of the failure message.
    assert.ok(!/\n\s+at |node:internal|TypeError/.test(r.err), 'stack trace for ' + args.join(' '))
    assert.equal(r.code, 2, args.join(' '))
    assert.equal(r.out, '')
    return r.err
  }
  const runs = [
    ['diff', 'main', '--litteral'],
    ['test', 'main', '--timeout=5'],
    ['diff', 'main', '--nope'],
    ['review', 'main', '--goal'],
    ['answer', 'RULE', '--expr', 'src/price.ts#price(-9)', '--want', '-8'],
  ]
  const results = await Promise.all(runs.map((args) => jibe(args)))
  // Check them in order, so the first failure is the same in every run.
  const [near, prefix, far, empty, negative] = results.map((r, i) => wrong(r, ...runs[i]))
  assert.match(near, /^Unknown option '--litteral'\. Did you mean --literal\?\nRun jibe diff --help/)
  assert.match(prefix, /'--timeout'\. Did you mean --timeout-ms\?/)
  assert.match(far, /^Unknown option '--nope'\.\nRun jibe diff --help/)
  assert.match(empty, /--goal/)
  // A negative number looks like an option. Keep the hint that fixes it.
  assert.match(negative, /--want=[^]*jibe answer --help/)
})

test('The help lists every command and says what the ref means', async (t) => {
  const { jibe } = repo(t, shop)
  const { out } = await jibe(['--help'])
  const commands = new Set([...readFileSync(cli, 'utf8').matchAll(/cmd === '(\w+)'/g)].map((m) => m[1]))
  assert.ok(commands.size > 8, 'found the commands')
  for (const cmd of commands) assert.match(out, new RegExp(`^jibe ${cmd}\\b`, 'm'), cmd)
  assert.match(out, /^jibe diff main .*\n +.*as it is now.*\n +.*only your own changes, use jibe diff main\.\.\. /m)
})

test('An option that a command would ignore is an error, and says where it belongs', async (t) => {
  const { put, jibe } = repo(t, shop)
  put('src/price.ts', price(2))
  const cases: [string[], RegExp][] = [
    // Someone reading only the exit code took this for "nothing changed".
    [['diff', 'HEAD', '--expect', 'same'], /jibe diff doesn't use --expect\. .*jibe try or jibe test/],
    [['ask', 'HEAD', '--blind'], /jibe ask doesn't use --blind\. .*jibe diff or jibe holes/],
    [['try', 'HEAD', '--timeout-ms', '5'], /jibe try doesn't use --timeout-ms\. .*jibe test/],
    [['--expect', 'same'], /jibe on its own doesn't use --expect/],
    [['slim', 'HEAD', '--goal', 'Raise prices', '--run'], /jibe slim doesn't use --run\. .*jibe review/],
    [['diff', '--base', 'main'], /jibe diff main/],
    [['review', 'HEAD', '--goal', 'Raise prices', '--run', '--agent'], /Choose --run or --agent/],
    [['verify', 'main'], /jibe verify takes no arguments/],
  ]
  const results = await Promise.all(cases.map(([args]) => jibe(args)))
  for (const [i, r] of results.entries()) {
    const [args, message] = cases[i]
    assert.equal(r.code, 2, args.join(' '))
    assert.equal(r.out, '', args.join(' '))
    assert.match(r.err, message)
  }
})

test('Every command in the help and the guides uses options that the command accepts', () => {
  const root = join(import.meta.dirname, '..')
  const pages = ['README.md', 'AGENTS.md', ...globSync('{docs,skills/**}/*.md', { cwd: root })]
  const texts = [
    ...Object.keys(commands).map(help),
    ...pages.map((page) => readFileSync(join(root, page), 'utf8')),
  ]
  let seen = 0
  for (const text of texts)
    for (const [, line] of text.replaceAll('\\\n', ' ').matchAll(/(?:^\s*|`|\$ )(?:bin\/)?jibe\b([^`\n]*)/gm)) {
      const cmd = line.match(/^ ([a-z]+)\b/)?.[1] ?? ''
      const given = [...line.matchAll(/ --([a-z-]+)/g)].map((m) => m[1])
      if (!Object.hasOwn(uses, cmd) || !given.length) continue
      seen++
      assert.equal(misuse(cmd, given), undefined, 'jibe' + line)
    }
  assert.ok(seen > 40, 'found the examples')
  for (const name of Object.keys(options))
    assert.ok(name === 'help' || Object.values(uses).some((names) => names.includes(name)), name)
})

test('jibe says when a report it writes will count as a change', async (t) => {
  const { jibe } = repo(t, { ...shop, '.gitignore': 'ignored.json\n' })
  const counted = /jibe will count (\S+) as a change/
  const [slim, inside, page, outside, ignored, prose] = await Promise.all([
    jibe(['slim', 'HEAD', '--goal', 'Raise prices', '--json', '--html', 'slim.html']),
    jibe(['diff', 'HEAD', '--json', '--out', 'evidence.json']),
    jibe(['diff', 'HEAD', '--json', '--html', 'review.html']),
    jibe(['diff', 'HEAD', '--out', '../evidence.json']),
    jibe(['diff', 'HEAD', '--out', 'ignored.json']),
    jibe(['bootstrap', '--out', 'draft.md']),
  ])
  assert.equal(slim.err.match(counted)?.[1], 'slim.html')
  assert.equal(inside.err.match(counted)?.[1], 'evidence.json')
  assert.match(inside.err, /\.\.\/evidence\.json/)
  assert.equal(page.err.match(counted)?.[1], 'review.html')
  assert.ok(JSON.parse(page.out), 'the note stays out of the JSON')
  for (const quiet of [outside, ignored, prose]) assert.equal(quiet.err, '')
})
