import test from 'node:test'
import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { misuse, options, uses } from '../src/options.ts'
import { cli, price, repo, shop, type Result } from './repo.ts'

test('A diff that compared nothing exits 3 and says so', async (t) => {
  const { put, commit, ax } = repo(t, {
    ...shop,
    'src/total.ts': 'export const total = (o: { a: number }) => o.a\n',
    'src/clock.ts': 'export const clock = (n: number) => n\n',
    'test/clock.test.ts': "import { clock } from '../src/clock.ts'\nclock(1)\n",
  })
  const nothing = /^Nothing was compared, so this is not a pass\..*/m
  const run = async (code: number, why: string) => {
    const [text, json] = await Promise.all([ax(['diff', 'HEAD']), ax(['diff', 'HEAD', '--json'])])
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
  assert.match((await run(3, 'a changed file that ax diff cannot replay'))!, /package\.json/)
})

test('A mistyped option is a usage error with a way forward', async (t) => {
  const { ax } = repo(t, shop)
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
  const results = await Promise.all(runs.map((args) => ax(args)))
  // Check them in order, so the first failure is the same in every run.
  const [near, prefix, far, empty, negative] = results.map((r, i) => wrong(r, ...runs[i]))
  assert.match(near, /^Unknown option '--litteral'\. Did you mean --literal\?\nRun ax --help/)
  assert.match(prefix, /'--timeout'\. Did you mean --timeout-ms\?/)
  assert.match(far, /^Unknown option '--nope'\.\nRun ax --help/)
  assert.match(empty, /--goal/)
  // A negative number looks like an option. Keep the hint that fixes it.
  assert.match(negative, /--want=[^]*ax answer --help/)
})

test('The help lists every command and says what the ref means', async (t) => {
  const { ax } = repo(t, shop)
  const { out } = await ax(['--help'])
  const commands = new Set([...readFileSync(cli, 'utf8').matchAll(/cmd === '(\w+)'/g)].map((m) => m[1]))
  assert.ok(commands.size > 8, 'found the commands')
  for (const cmd of commands) assert.match(out, new RegExp(`^ax ${cmd}\\b`, 'm'), cmd)
  assert.match(out, /^ax diff main .*\n +.*as it is now.*\n +.*git merge-base main HEAD/m)
})

test('An option that a command would ignore is an error, and says where it belongs', async (t) => {
  const { put, ax } = repo(t, shop)
  put('src/price.ts', price(2))
  const cases: [string[], RegExp][] = [
    // Someone reading only the exit code took this for "nothing changed".
    [['diff', 'HEAD', '--expect', 'same'], /ax diff doesn't use --expect\. .*ax try or ax test/],
    [['ask', 'HEAD', '--blind'], /ax ask doesn't use --blind\. .*ax diff or ax holes/],
    [['try', 'HEAD', '--timeout-ms', '5'], /ax try doesn't use --timeout-ms\. .*ax test/],
    [['--expect', 'same'], /ax on its own doesn't use --expect/],
    [['slim', 'HEAD', '--goal', 'Raise prices', '--run'], /ax slim doesn't use --run\. .*ax review/],
    [['diff', '--base', 'main'], /ax diff main/],
    [['review', 'HEAD', '--goal', 'Raise prices', '--run', '--agent'], /Choose --run or --agent/],
    [['verify', 'main'], /ax verify takes no arguments/],
  ]
  const results = await Promise.all(cases.map(([args]) => ax(args)))
  for (const [i, r] of results.entries()) {
    const [args, message] = cases[i]
    assert.equal(r.code, 2, args.join(' '))
    assert.equal(r.out, '', args.join(' '))
    assert.match(r.err, message)
  }
})

test('Every command in the help and the guides uses options that the command accepts', async (t) => {
  const { ax } = repo(t, shop)
  const root = join(import.meta.dirname, '..')
  const pages = ['README.md', 'AGENTS.md', ...globSync('{docs,skills/**}/*.md', { cwd: root })]
  const texts = [
    (await ax(['--help'])).out,
    (await ax(['answer', '--help'])).out,
    ...pages.map((page) => readFileSync(join(root, page), 'utf8')),
  ]
  let seen = 0
  for (const text of texts)
    for (const [, line] of text.replaceAll('\\\n', ' ').matchAll(/(?:^\s*|`|\$ )(?:bin\/)?ax\b([^`\n]*)/gm)) {
      const cmd = line.match(/^ ([a-z]+)\b/)?.[1] ?? ''
      const given = [...line.matchAll(/ --([a-z-]+)/g)].map((m) => m[1])
      if (!Object.hasOwn(uses, cmd) || !given.length) continue
      seen++
      assert.equal(misuse(cmd, given), undefined, 'ax' + line)
    }
  assert.ok(seen > 40, 'found the examples')
  for (const name of Object.keys(options))
    assert.ok(name === 'help' || Object.values(uses).some((names) => names.includes(name)), name)
})

test('ax says when a report it writes will count as a change', async (t) => {
  const { ax } = repo(t, { ...shop, '.gitignore': 'ignored.json\n' })
  const counted = /ax will count (\S+) as a change/
  const [slim, inside, page, outside, ignored, prose] = await Promise.all([
    ax(['slim', 'HEAD', '--goal', 'Raise prices', '--json', '--html', 'slim.html']),
    ax(['diff', 'HEAD', '--json', '--out', 'evidence.json']),
    ax(['diff', 'HEAD', '--json', '--html', 'review.html']),
    ax(['diff', 'HEAD', '--out', '../evidence.json']),
    ax(['diff', 'HEAD', '--out', 'ignored.json']),
    ax(['bootstrap', '--out', 'draft.md']),
  ])
  assert.equal(slim.err.match(counted)?.[1], 'slim.html')
  assert.equal(inside.err.match(counted)?.[1], 'evidence.json')
  assert.match(inside.err, /\.\.\/evidence\.json/)
  assert.equal(page.err.match(counted)?.[1], 'review.html')
  assert.ok(JSON.parse(page.out), 'the note stays out of the JSON')
  for (const quiet of [outside, ignored, prose]) assert.equal(quiet.err, '')
})
