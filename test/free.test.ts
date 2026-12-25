import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'

const cli = join(import.meta.dirname, '../src/cli.ts')
const authority = ['--scope', 'tag list', '--by', 'Owner', '--source', 'review/7']
const rule = ['answer', 'Order of tags is arbitrary', '--free', 'tags.ts#tags', ...authority]
const free = [...rule, '--within', 'any']
const within = [...rule, '--within', 'test/check.ts#sameTags']
// Says how far the freedom goes. Order may change. The tags and their counts may not.
const checker = `const sorted = (a: string[]) => JSON.stringify([...a].sort())
export const sameTags = (before: string[], after: string[]) => sorted(before) === sorted(after)`
const unique = 'const unique = (a: string[]) => [...new Set(a)]\n'
const before = unique + 'export function tags(a: string[]) { return unique(a) }'
const label = "\nexport function label(a: string[]) { return unique(a).join(', ') }"
const sort = (source: string) => source.replace('[...new Set(a)]', '[...new Set(a)].sort()')
const sorted = sort(before)
const calls = "import { tags, label } from './tags'; tags(['b', 'a', 'b']); tags(['d', 'c']); label(['b', 'a'])"

function fixture(t: TestContext, after: string, base = before) {
  const dir = mkdtempSync(join(tmpdir(), 'jibe-free-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  // jibe prints the folder's name. Keep it fixed so a failure reads the same each time.
  const cwd = join(dir, 'tags')
  mkdirSync(cwd)
  const git = (...args: string[]) => execFileSync('git', args, { cwd })
  const put = (name: string, text: string) => {
    mkdirSync(dirname(join(cwd, name)), { recursive: true })
    writeFileSync(join(cwd, name), text)
  }
  const commit = () => {
    git('add', '-A')
    const id = ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false']
    git(...id, 'commit', '-qm', 'step')
  }
  const jibe = (...args: string[]) => {
    const r = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' })
    return { code: r.status, text: r.stdout + r.stderr }
  }
  git('init', '-qb', 'main')
  put('tags.ts', base)
  put('tags.test.ts', calls)
  commit()
  put('tags.ts', after)
  const grant = (args = free) => {
    const r = jibe(...args)
    assert.equal(r.code, 0, r.text)
  }
  return { put, commit, jibe, grant, saved: () => readFileSync(join(cwd, 'decisions.jsonl'), 'utf8') }
}

test('A function that is free to change stops raising questions and still shows its difference', (t) => {
  const { jibe, saved } = fixture(t, sorted)
  assert.match(jibe('ask', 'main').text, /ASK  tags\(/)
  const legacy = jibe('answer', 'main', 'Order', '--keep', 'either', ...authority)
  assert.equal(legacy.code, 2)
  assert.match(legacy.text, /--free tags\.ts#tags --within/)
  const recorded = jibe(...free)
  assert.equal(recorded.code, 0, recorded.text)
  assert.match(recorded.text, /Recorded free to change/)
  const record = JSON.parse(saved())
  assert.deepEqual([record.free, record.within, record.cases], ['tags.ts#tags', 'any', []])
  const asked = jibe('ask', 'main')
  assert.equal(asked.code, 0, asked.text)
  assert.doesNotMatch(asked.text, /ASK|REVIEW GENERATED/)
  assert.match(asked.text, /FREE TO CHANGE  Order of tags is arbitrary · tag list · Owner · review\/7/)
  assert.match(asked.text, /recorded in this change/)
  assert.match(asked.text, /[2-9] calls differ, for example tags\(.*\["b", "a"\] → \["a", "b"\]/)
  for (const args of [[], ['--run', '--base', 'main'], ['diff', 'main']])
    assert.match(jibe(...args).text, /FREE TO CHANGE  Order of tags is arbitrary/, args.join(' '))
})

test('A freedom covers the differences its check allows and asks about the rest', (t) => {
  const { jibe, put, saved } = fixture(t, sorted)
  put('test/check.ts', checker)
  assert.equal(jibe(...within).code, 0)
  assert.match(JSON.parse(saved()).checkSha256, /^[0-9a-f]{64}$/)
  const reordered = jibe('ask', 'main')
  assert.equal(reordered.code, 0, reordered.text)
  assert.doesNotMatch(reordered.text, /ASK|REVIEW GENERATED/)
  assert.match(reordered.text, /within test\/check\.ts#sameTags/)
  for (const [body, result] of [
    ['[...a]', '\\["b", "a", "b"\\]'],
    ['unique(a).slice(1)', '\\["a"\\]'],
    ['[]', '\\[\\]'],
  ]) {
    put('tags.ts', before.replace('return unique(a)', 'return ' + body))
    const { text } = jibe('ask', 'main')
    assert.match(text, new RegExp('ASK  tags\\(\\["b","a","b"\\]\\)  \\["b", "a"\\] → ' + result), body)
    assert.match(text, /Order of tags is arbitrary \(this goes further\)/, body)
  }
  // Without a comparison of the calls, never imply that the difference fits.
  assert.match(jibe('diff', 'main').text, /FREE TO CHANGE .* · run jibe ask to see if this change fits/)
})

test('A change cannot widen its own freedom by editing the check, and a broken check covers nothing', (t) => {
  const { jibe, grant, put, commit } = fixture(t, before)
  put('test/check.ts', checker)
  grant(within)
  commit()
  put('tags.ts', before.replace('return unique(a)', 'return []'))
  put('test/check.ts', 'export const sameTags = () => true')
  const widened = jibe('ask', 'HEAD')
  assert.equal(widened.code, 3, widened.text)
  assert.match(widened.text, /ASK  tags/)
  assert.match(widened.text, /test\/check\.ts  Decision check edited or removed/)
  commit()
  put('tags.ts', before)
  const later = jibe('ask', 'HEAD')
  assert.equal(later.code, 3, later.text)
  assert.match(later.text, /Checker changed or missing/)
  assert.match(later.text, /ASK  tags/)
  for (const body of ["{ throw Error('no') }", '"yes"', '1']) {
    const other = fixture(t, sorted)
    other.put('test/check.ts', 'export const sameTags = () => ' + body)
    other.grant(within)
    const r = other.jibe('ask', 'main')
    assert.equal(r.code, 3, r.text)
    assert.match(r.text, /ASK  tags/, body)
    assert.match(r.text, /UNCHECKED  test\/check\.ts#sameTags/, body)
  }
})

test('Freedom for one function does not cover another that shares the changed code', (t) => {
  const { jibe, grant } = fixture(t, sort(before + label), before + label)
  grant()
  const { text } = jibe('ask', 'main')
  assert.match(text, /ASK  label\(\["b","a"\]\)/)
  assert.doesNotMatch(text, /ASK  tags/)
  assert.doesNotMatch(text, /One change reaches/)
})

test('Exact decisions and approved properties still hold on a function that is free to change', (t) => {
  const { jibe, grant, put, commit } = fixture(t, sorted)
  put(
    'test/check.ts',
    `import { tags } from '../tags'
export const keepsAll = () => tags(['b', 'a', 'b']).length === 2`,
  )
  const property = ['--property', 'test/check.ts#keepsAll()', '--status', 'approved']
  assert.equal(jibe('answer', 'Every tag is kept', ...property, ...authority).code, 0)
  grant()
  assert.equal(jibe('ask', 'main').code, 0)
  commit()
  put('tags.ts', before.replace('[...new Set(a)]', '[...new Set(a)].slice(1)'))
  const lost = jibe('ask', 'HEAD')
  assert.equal(lost.code, 1, lost.text)
  assert.match(lost.text, /BREAKS A DECISION  Every tag is kept/)
  put('tags.ts', before)
  const exact = ['--expr', 'tags.ts#tags(["b","a"])', '--want', '["a","b"]']
  assert.equal(jibe('answer', 'This one is sorted', ...exact, ...authority).code, 0)
  const broken = jibe('ask', 'HEAD')
  assert.equal(broken.code, 1, broken.text)
  assert.match(broken.text, /BREAKS A DECISION  This one is sorted/)
})

test('A free function that starts to throw or change its arguments is still a question', (t) => {
  const { jibe, grant, put } = fixture(t, before.replace('return unique(a) }', "throw Error('no tags') }"))
  grant()
  const thrown = jibe('ask', 'main').text
  assert.match(thrown, /ASK  tags\(.*→ throws Error/)
  assert.match(thrown, /Order of tags is arbitrary \(return values only\)/)
  put('tags.ts', before.replace('return unique(a) }', 'return unique(a.sort()) }'))
  assert.match(jibe('ask', 'main').text, /ASK  tags\(.*args → \[\["a", "b", "b"\]\]/)
})

test('A free function that cannot run is reported as missing evidence', (t) => {
  const { jibe, grant } = fixture(t, before.replace('return unique(a) }', 'while (true) {} }'))
  grant()
  const { code, text } = jibe('ask', 'main')
  assert.equal(code, 3, text)
  assert.match(text, /NO EVIDENCE for 1 exports/)
})

test('Only an existing exported function can be free, and the record stands alone', (t) => {
  const { jibe, put, commit } = fixture(t, sorted)
  const name = (id: string, ...more: string[]) =>
    jibe('answer', 'Rule', '--free', id, '--within', 'any', ...authority, ...more)
  const vague = jibe(...rule)
  assert.equal(vague.code, 2)
  assert.match(vague.text, /--within/)
  assert.equal(jibe('answer', 'Rule', '--within', 'any', ...authority).code, 2)
  assert.equal(jibe(...rule, '--within', 'anything').code, 2)
  for (const id of ['tags.ts#tgas', 'tags.ts#unique', 'gone.ts#tags', 'tags.test.ts#tags']) {
    const r = name(id)
    assert.equal(r.code, 2, id)
    assert.match(r.text, /exported function/, id)
  }
  assert.equal(name('tags.ts').code, 2)
  assert.match(jibe('answer', 'Rule', '--free', 'tags.ts#tags', '--within', 'any', '--by', 'Owner').text, /--source/)
  for (const extra of [
    ['--expr', 'tags.ts#tags([])', '--want', '[]'],
    ['--want', '[]'],
    ['--status', 'approved'],
    ['--keep', 'either'],
  ])
    assert.equal(name('tags.ts#tags', ...extra).code, 2, extra.join(' '))
  assert.equal(jibe(...free).code, 0)
  commit()
  // A later function of the same name must not inherit this freedom unseen.
  put('tags.ts', sorted.replaceAll('tags(', 'names('))
  const gone = jibe('ask', 'HEAD')
  assert.equal(gone.code, 3, gone.text)
  assert.match(gone.text, /UNCHECKED  tags\.ts#tags  .*Order of tags is arbitrary/)
})

test('Moving the freedom, changing its extent or removing it is an edited decision', (t) => {
  const { jibe, grant, put, commit, saved } = fixture(t, sort(before + label), before + label)
  grant()
  commit()
  assert.doesNotMatch(jibe('ask', 'HEAD').text, /recorded in this change/)
  const record = saved()
  const moved = record.replace('tags.ts#tags', 'tags.ts#label')
  const resized = record.replace('"within":"any"', '"within":"test/check.ts#sameTags","checkSha256":"' + '0'.repeat(64) + '"')
  for (const text of [moved, resized, '']) {
    put('decisions.jsonl', text)
    const r = jibe('ask', 'HEAD')
    assert.equal(r.code, 1, r.text)
    assert.match(r.text, /EDITS A DECISION  Order of tags is arbitrary/)
  }
  put('decisions.jsonl', record.replace('"cases":[]', '"cases":[],"witness":{"id":"a.ts#b","args":[],"want":"1"}'))
  assert.equal(jibe('ask', 'HEAD').code, 2)
})
