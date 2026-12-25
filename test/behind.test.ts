import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { label, price, repo, shop, type Result } from './repo.ts'

// A teammate changes the price on main after this branch starts. The branch
// changes only the label.
function diverged(t: TestContext, extra: Record<string, string> = {}) {
  const r = repo(t, { ...shop, ...extra })
  const fork = r.git('rev-parse', 'HEAD')
  r.git('checkout', '-qb', 'work')
  r.commit({ 'src/label.ts': label('!') }, 'mine')
  r.git('checkout', '-q', 'main')
  const main = r.commit({ 'src/price.ts': price(2) }, 'theirs')
  r.git('checkout', '-q', 'work')
  return { ...r, fork, main }
}
// Findings start with two spaces. Split there so a hint can't be credited to
// the wrong one.
const finding = (r: Result, id: string) =>
  r.out.split(/\n(?=  \S|\d)/).find((block) => block.startsWith('  ') && block.includes(id)) ?? ''
const warned = /your checkout doesn't have|may not be your change/

test('A newer change on the base is named as such, and the comparison stays direct', async (t) => {
  const { jibe, fork, main } = diverged(t)
  const [direct, machine, own] = await Promise.all([
    jibe(['diff', 'main']),
    jibe(['diff', 'main', '--json']),
    jibe(['diff', 'main...']),
  ])
  assert.match(direct.out, /^main has 1 commit your checkout doesn't have\. It changes src\/price\.ts,/)
  assert.match(direct.out, /^To compare only your own changes, use main\.\.\. instead of main\.$/m)
  assert.match(finding(direct, 'src/price.ts#price'), /3 → 2[^]*may not be your change/)
  assert.match(finding(direct, 'src/label.ts#label'), /changed/)
  assert.doesNotMatch(finding(direct, 'src/label.ts#label'), warned)
  // SPEC.md promises the supplied tree, so the base must not move to the fork.
  const report = JSON.parse(machine.out)
  assert.equal(report.base, main)
  assert.deepEqual(report.behind, { commits: 1, mergeBase: fork, files: ['src/price.ts'] })
  // The suggestion has to do what it says.
  assert.match(own.out, /src\/label\.ts#label/)
  assert.doesNotMatch(own.out, /src\/price\.ts/)
  assert.doesNotMatch(own.out, warned)
})

test('A ref with three dots leaves out newer work on it, in every command', async (t) => {
  const { jibe, git, put, fork } = diverged(t)
  put('src/extra.ts', price(5))
  const probe = "import { label } from './src/label.ts'\nconsole.log(label('a'))\n"
  const commands = [
    ['diff', 'main...'],
    ['diff', 'main...HEAD'],
    ['ask', 'main...'],
    ['test', 'main...'],
    ['try', 'main...', '--expect', 'different'],
    ['--base', 'main...'],
    ['--run', '--base', 'main...'],
    ['slim', 'main...', '--goal', 'Shout'],
  ]
  const results = await Promise.all(
    commands.map((args) => Promise.all([jibe(args, probe), jibe([...args, '--json'], probe)])),
  )
  for (const [i, [text, json]] of results.entries()) {
    const name = commands[i].join(' ')
    assert.notEqual(text.code, 2, name + text.err)
    assert.match(text.out, new RegExp(fork.slice(0, 9) + '|^ASK'), name)
    assert.doesNotMatch(text.out, warned, name)
    assert.doesNotMatch(json.out, /src\/price\.ts"/, name + ' --json')
    assert.equal(JSON.parse(json.out).behind, undefined, name)
  }
  const local = JSON.parse(results[0][1].out)
  assert.deepEqual(local.files, ['src/extra.ts', 'src/label.ts'], 'keeps uncommitted work')
  const who = ['--by', 'Owner', '--source', 'PR-1']
  const keep = await jibe(['answer', 'main...', 'Label', 'src/label.ts#label', '--keep', 'after', ...who])
  assert.match(keep.err, /^Error: This would approve 7 calls/, 'compared, with no warning first')

  // Merging main moves the split, so work already merged from it stays out too.
  git('merge', '-q', '--no-edit', 'main')
  const merged = JSON.parse((await jibe(['diff', 'main...', '--json'])).out)
  assert.equal(merged.base, git('rev-parse', 'main'))
  assert.ok(!merged.files.includes('src/price.ts'))
})

test('A finding with two causes still says when one of them is newer work', async (t) => {
  const total = (end: string) =>
    `import { price } from './price.ts'\nexport const total = (n: number) => price(n) + '${end}'\n`
  const use = { 'test/total.test.ts': "import { total } from '../src/total.ts'\ntotal(1)\n" }
  const { jibe, commit } = diverged(t, { 'src/total.ts': total(''), ...use })
  commit({ 'src/total.ts': total('!') })
  // The shortest path shows only the local edit to total.
  const both = finding(await jibe(['diff', 'main']), 'src/total.ts#total')
  assert.match(both, /may not be your change\. main has a newer src\/price\.ts/)
})

test('Every command that compares with the base says when the base has newer work', async (t) => {
  const { jibe, cwd } = diverged(t)
  const probe = "import { price } from './src/price.ts'\nconsole.log(price(1))\n"
  const commands = [
    ['ask', 'main'],
    ['test', 'main'],
    ['try', 'main'],
    ['--base', 'main'],
    ['--run', '--base', 'main'],
  ]
  const results = await Promise.all(
    commands.map((args) => Promise.all([jibe(args, probe), jibe([...args, '--json'], probe)])),
  )
  for (const [i, [text, json]] of results.entries()) {
    const name = commands[i].join(' ')
    assert.match(text.out, /main has 1 commit your checkout doesn't have/, name)
    assert.deepEqual(JSON.parse(json.out).behind?.files, ['src/price.ts'], name + ' --json')
  }
  // These print only JSON or a receipt, so their caution can't share stdout.
  const holes = await jibe(['holes', 'main'])
  assert.ok(Array.isArray(JSON.parse(holes.out)))
  assert.match(holes.err, warned)
  const who = ['--by', 'Owner', '--source', 'PR-1']
  const keep = await jibe(['answer', 'main', 'Price', 'src/price.ts#price', '--keep', 'after', ...who])
  assert.match(keep.err, warned)
  await jibe(['diff', 'main', '--html', 'report.html'])
  assert.match(readFileSync(join(cwd, 'report.html'), 'utf8'), /"newer":\["src\/price\.ts"\]/)
})

test('A base with nothing that could mislead stays quiet', async (t) => {
  const { git, commit, jibe } = repo(t, shop)
  const quiet = async (why: string) => assert.doesNotMatch((await jibe(['diff', 'main'])).out, warned, why)
  git('checkout', '-qb', 'work')
  commit({ 'src/label.ts': label('!') })
  await quiet('the base is an ancestor')
  git('checkout', '-q', 'main')
  commit({ 'README.md': 'New prices\n' })
  git('checkout', '-q', 'work')
  await quiet('only prose is newer')
  git('checkout', '-q', 'main')
  const theirs = commit({ 'src/price.ts': price(2) })
  git('checkout', '-q', 'work')
  git('cherry-pick', theirs)
  await quiet('the checkout already has the same change')
  git('merge', '-q', '--no-edit', 'main')
  await quiet('the branch has merged the base')
})

test('A shallow clone says it cannot tell whose change it is', async (t) => {
  const { jibe, cwd } = diverged(t)
  const parent = mkdtempSync(join(tmpdir(), 'jibe-shallow-'))
  t.after(() => rmSync(parent, { recursive: true, force: true }))
  const clone = join(parent, 'clone')
  execFileSync('git', ['clone', '-q', '--depth', '1', '--no-single-branch', 'file://' + cwd, clone])
  const r = await jibe(['diff', 'origin/main'], '', clone)
  assert.match(r.out, /share no commits here, so jibe can't tell[^]*git fetch --unshallow/)
  assert.match(r.out, /src\/price\.ts#price/)
  // Falling back to a direct comparison would show the teammate's work as yours.
  const own = await jibe(['diff', 'origin/main...'], '', clone)
  assert.equal(own.code, 2)
  assert.equal(own.out, '')
  assert.match(own.err, /^origin\/main and your checkout share no commits here[^]*git fetch --unshallow/)
})

test('Newer code on the base cannot satisfy --expect different', async (t) => {
  const check = (name: string, call: string, want: string) => `import test from 'node:test'
import assert from 'node:assert/strict'
import { ${name} } from '../src/${name}.ts'
test('${name}', () => assert.equal(${call}, ${want}))
`
  // Passes here and fails on main, though nothing on this branch touched it.
  const { jibe, fork } = diverged(t, { 'test/price.test.ts': check('price', 'price(1)', '2') })
  const probe = "import { price } from './src/price.ts'\nconsole.log(price(1))\n"
  const [test, trial, ownTest, ownTrial] = await Promise.all([
    jibe(['test', 'main', '--expect', 'different']),
    jibe(['try', 'main', '--expect', 'different'], probe),
    jibe(['test', fork, '--expect', 'different']),
    jibe(['try', fork, '--expect', 'different'], probe),
  ])
  for (const r of [test, trial]) {
    assert.equal(r.code, 3, r.out)
    assert.match(r.out, /main has newer code that could explain the difference/)
    assert.doesNotMatch(r.out, /· met|As you predicted/)
  }
  assert.equal(ownTest.code, 1, 'against the fork, this test shows nothing')
  assert.equal(ownTrial.code, 1)

  // A real witness still counts if the newer commits only touch prose.
  const mine = repo(t, shop)
  mine.git('checkout', '-qb', 'work')
  mine.commit({ 'src/label.ts': label('!'), 'test/label.test.ts': check('label', "label('a')", "'a!'") })
  mine.git('checkout', '-q', 'main')
  mine.commit({ 'README.md': 'New prices\n' })
  mine.git('checkout', '-q', 'work')
  const real = await mine.jibe(['test', 'main', '--expect', 'different'])
  assert.equal(real.code, 0, real.out)
  assert.match(real.out, /Expected different · met/)
})
