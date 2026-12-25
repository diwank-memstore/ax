import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { repo } from './repo.ts'
import { buildBook, compileBook, editions } from '../src/book.ts'

const decision = [
  '## Round up a partial hour.',
  '',
  '- By Example',
  '- Source test',
  '- On 2026-12-24',
  '',
  '```decision',
  'meter.ts#charge(61)',
  'returns 2',
  '```',
  '',
].join('\n')
const meter = 'export function charge(minutes:number) {return Math.ceil(minutes/60)}'

test('view reads the sidecar without a root document and preserves a counterexample', async (t) => {
  const r = repo(t, { 'meter.ts': meter, 'meter.decisions.mdx': decision })
  const cmd = ['view', '--build', '--json', '--run']
  const ok = await r.jibe(cmd)
  assert.equal(ok.code, 0, ok.err)
  assert.equal(JSON.parse(ok.out).counts.pass, 1)
  r.put('meter.ts', meter.replace('ceil', 'floor'))
  const changed = await r.jibe(cmd)
  assert.equal(changed.code, 1, changed.err)
  const get = () => JSON.parse(readFileSync(join(r.cwd, '.jibe/book/jibe-book.json'), 'utf8'))
  const b = get()
  assert.equal(b.root.title, 'shop')
  assert.equal(b.root.children[0].blocks[0].checks[0].got, '1')
  assert.equal(b.counts.fail, 1)
  assert.equal(b.sources[0].text, decision)
  r.put('meter.ts', '')
  assert.equal((await r.jibe(cmd)).code, 3)
  assert.equal(get().counts.unknown, 1)
})
test('view is inert by default, encodes raw prose, and reports an unmatched test as unknown', async (t) => {
  const files = {
    'SPEC.mdx':
      '# Meter\n\n## Billing\n\n### Minutes\n\n`</script>`\n\n<Tests file="cost.test.ts" name="absent" />',
    'cost.test.ts':
      "import {writeFileSync} from 'node:fs';writeFileSync('ran','yes');import {test} from 'node:test';test('real',()=>{})",
  }
  const r = repo(t, files)
  const result = await r.jibe(['view', '--json'])
  assert.equal(result.code, 0, result.err)
  assert.equal(JSON.parse(result.out).counts.idle, 1)
  assert.equal(existsSync(join(r.cwd, 'ran')), false)
  const html = readFileSync(join(r.cwd, '.jibe/book/index.html'), 'utf8')
  assert.equal(html.match(/<\/script>/g)?.length, 2)
  const b = await compileBook(r.cwd, files, true)
  assert.equal(existsSync(join(r.cwd, 'ran')), true)
  assert.equal(b.counts.unknown, 1)
  assert.equal(b.root.children[0].children[0].id, 'minutes')
  await assert.rejects(compileBook(r.cwd, { 'SPEC.mdx': '# Meter\n\n{2+2}' }), /Unsupported/)
})
test('a trace projects only the requested array and checks the actual terminal state', async () => {
  const files = {
    'SPEC.mdx':
      '# Queue\n\n<Trace start="q.ts#empty" step="q.ts#add" grid="items" columns="1" inputs=\'[8,4]\' expect=\'{"count":2}\' />',
    'q.ts':
      'export function empty(){return {items:[null],count:0}};export function add(q,n){return {items:[...q.items,n],count:q.count+1,extra:"omit"}}',
  }
  const b = await compileBook('.', files, true)
  assert.equal(b.counts.pass, 1)
  assert.deepEqual(b.root.blocks[0].frames, [[null], [null, 8], [null, 8, 4]])
  assert(!JSON.stringify(b).includes('omit'))
  files['q.ts'] = files['q.ts'].replace('count+1', 'count+2')
  assert.equal((await compileBook('.', files, true)).counts.fail, 1)
  assert.equal((await compileBook('.', { 'SPEC.mdx': files['SPEC.mdx'] }, true)).counts.unknown, 1)
})
test('only changes to an authored tier or its source produce history, independent of runs', async () => {
  const files = {
    'SPEC.mdx':
      '# Meter\n\nWe round up.\n\n<Why>Part of an hour counts.</Why>\n\n<How>Use the next integer.</How>\n\n<Code src="meter.ts#charge" />',
    'meter.ts': meter,
    'meter.decisions.mdx': decision,
  }
  const old = await compileBook('.', files)
  const existing = editions(old.root, 'start')
  const checked = await compileBook('.', files, true)
  assert.deepEqual(editions(checked.root, 'tested', { ...old, history: existing }), existing)
  assert(checked.root.blocks.find((b) => b.kind === 'excerpt')?.html?.includes('ceil'))
  files['meter.ts'] = meter.replace('ceil', 'floor')
  const next = await compileBook('.', files)
  const log = editions(next.root, 'edit', { ...old, history: existing })
  assert.deepEqual(
    log[1].changes.map((c) => [c.id, c.tier, c.action, c.kinds]),
    [
      ['meter', 'how', 'updated', ['code']],
      ['meter-decisions-mdx', 'how', 'updated', ['code']],
    ],
  )
  files['SPEC.mdx'] = files['SPEC.mdx'].replace('hour counts', 'hour still counts')
  const why = await compileBook('.', files)
  assert.deepEqual(
    editions(why.root, 'later', { ...next, history: log })[2].changes.map((c) => c.tier),
    ['why'],
  )
})

test('plain Markdown needs no additional views and shell instructions stay in the book', async () => {
  const { root, counts } = await compileBook('.', {
    'SPEC.mdx': '# A\n\n## One\n\nUse this.\n\n```sh\nnode example.ts\n```',
  })
  assert.deepEqual(
    root.children[0].blocks.map((b) => b.tier),
    ['what', 'what'],
  )
  assert.equal(root.children[0].bindings, undefined)
  assert.equal(counts.pass, 0)
})
test('derive a decision table and code reference, embedding the declaration only on request', async () => {
  const files = { 'meter.ts': meter, 'meter.decisions.mdx': decision }
  const first = await compileBook('.', files)
  const section = first.root.children[0]
  assert.deepEqual(section.blocks[0].checks?.[0].call, { id: 'meter.ts#charge', args: [61] })
  assert.equal(section.bindings?.[0].line, 1)
  assert.deepEqual(section.bindings?.[0].params, ['minutes'])
  assert.equal(section.bindings?.[0].code, undefined)
  const embedded = await compileBook('.', files, false, true)
  assert.equal(embedded.root.children[0].bindings?.[0].code, meter)
  assert.equal(editions(embedded.root, 'next', first).length, 1)
})
test('a change to prose, a revised expectation and a changed result remain distinguishable', async () => {
  const files = { 'meter.ts': meter, 'meter.decisions.mdx': decision }
  const before = await compileBook('.', files, true)
  const later = async (s: string, code = meter) => {
    const next = await compileBook('.', { 'meter.ts': code, 'meter.decisions.mdx': s }, true)
    return editions(next.root, 'next', before)
      .at(-1)!
      .changes.flatMap((c) => c.kinds)
  }
  assert.deepEqual(await later(decision.replace('Round up', 'Bill for')), ['text'])
  assert.deepEqual(await later(decision.replace('returns 2', 'returns 3')), ['rule', 'result'])
  assert.deepEqual(await later(decision, meter.replace('ceil', 'floor')), ['result', 'code'])
})

test('a heading linked to its original anchor keeps its history when renamed', async () => {
  const before = await compileBook('.', { 'SPEC.mdx': '# Rounds\n\n## Who goes first\n\nThe loser starts.' })
  const after = await compileBook('.', {
    'SPEC.mdx': '# Rounds\n\n## [Opening Move](#who-goes-first)\n\nThe loser starts.',
  })
  assert.equal(after.root.children[0].id, 'who-goes-first')
  assert.equal(after.root.children[0].title, 'Opening Move')
  assert.deepEqual(editions(after.root, 'later', before).at(-1)!.changes, [
    { id: 'who-goes-first', title: 'Opening Move', tier: 'what', kinds: ['text'], action: 'updated' },
  ])
  for (const id of ['map', 'rounds', 'a/b', 'x%22', '']) {
    await assert.rejects(
      compileBook('.', { 'SPEC.mdx': '# Rounds\n\n## [Opening Move](#' + id + ')' }),
      /anchor/,
    )
  }
  const ordinary = await compileBook('.', { 'SPEC.mdx': '# Rounds\n\n## Summary\n\n## Summary' })
  assert.deepEqual(
    ordinary.root.children.map((s) => s.id),
    ['summary', 'summary-2'],
  )
})
test('each book resolves its own modules while repository checks still cover nested decisions', async (t) => {
  const child = 'packages/child/'
  const root = repo(t, {
    'SPEC.mdx': '# Parent',
    'meter.ts': meter.replace('ceil', 'floor'),
    'meter.decisions.mdx': decision.replace('returns 2', 'returns 1'),
    [child + 'SPEC.mdx']: '# Child',
    [child + 'meter.ts']: meter,
    [child + 'meter.decisions.mdx']: decision,
  })
  for (const prefix of ['', child]) {
    const r = await root.jibe(['view', '--run', '--json'], '', join(root.cwd, prefix))
    assert.equal(r.code, 0, r.err)
    assert.deepEqual(JSON.parse(r.out).counts, { pass: 1, fail: 0, unknown: 0, idle: 0 })
  }
  const { checkRecords, load } = await import('../src/answers.ts')
  const ids = () =>
    load(root.cwd, 'main')
      .now.map((a) => a.cases[0].id)
      .sort()
  assert.deepEqual(ids(), ['meter.ts#charge', child + 'meter.ts#charge'])
  assert.equal(checkRecords(root.cwd, 'main').kept.length, 2)
  const added = await root.jibe([
    'answer',
    'Two hours',
    '--mdx',
    '--expr',
    child + 'meter.ts#charge(120)',
    '--want',
    '2',
    '--by',
    'Reviewer',
    '--source',
    'test',
  ])
  assert.equal(added.code, 0, added.err)
  assert.match(readFileSync(join(root.cwd, child, 'meter.decisions.mdx'), 'utf8'), /^meter.ts#charge\(120\)$/m)
  assert.equal(checkRecords(root.cwd, 'main').kept.length, 3)
  root.put(child + 'meter.ts', meter.replace('ceil', 'floor'))
  assert.deepEqual(
    checkRecords(root.cwd, 'main').broken.map((b) => b.id),
    [child + 'meter.ts#charge'],
  )
  rmSync(join(root.cwd, child, 'SPEC.mdx'))
  assert.equal(load(root.cwd, 'main').edited.length, 1)
  // The original still runs in the child. The unscoped copy now also fails against the parent.
  assert.deepEqual(
    checkRecords(root.cwd, 'main')
      .broken.map((b) => b.id)
      .sort(),
    ['meter.ts#charge', child + 'meter.ts#charge'],
  )
})

test('the published example replays the game, its six approved calls and the original tests', async (t) => {
  const out = mkdtempSync(join(tmpdir(), 'jibe-sample-'))
  t.after(() => rmSync(out, { recursive: true, force: true }))
  const sample = join(import.meta.dirname, '../examples/tic-tac-toe')
  const built = await buildBook(sample, out, true, true)
  const b = JSON.parse(readFileSync(join(out, 'jibe-book.json'), 'utf8'))
  assert.deepEqual(built.counts, { pass: 19, fail: 0, unknown: 0, idle: 0 })
  type Node = {
    id: string
    children: Node[]
    blocks: { kind: string; checks?: unknown[]; frames?: unknown[] }[]
  }
  const flat = (s: Node): Node[] => [s, ...s.children.flatMap(flat)]
  const nodes = flat(b.root)
  const blocks = nodes.flatMap((n) => n.blocks)
  const count = (kind: string) => blocks.filter((b) => b.kind === kind).flatMap((b) => b.checks || []).length
  assert.equal(count('tests'), 11)
  assert.equal(count('decisions'), 6)
  assert.deepEqual(
    blocks.filter((b) => b.kind === 'trace').map((b) => b.frames?.length),
    [7, 10],
  )
  assert(nodes.some((n) => n.id === 'who-goes-first'))
  assert(nodes.some((n) => n.id === 'the-six-possible-outcomes'))
})

test('Building a book leaves the checkout clean', async (t) => {
  const { jibe, git } = repo(t, { 'SPEC.mdx': '# Meter\n\nCharge by the hour.\n', 'meter.ts': meter })
  assert.equal((await jibe(['view'])).code, 0)
  assert.equal(git('status', '--porcelain'), '')
  const diff = await jibe(['diff', 'HEAD'])
  assert.equal(diff.code, 0, diff.out)
  // Someone who commits a book on purpose can still do that elsewhere.
  assert.equal((await jibe(['view', '--out', 'site'])).code, 0)
  assert.match(git('status', '--porcelain'), /site\//)
})
