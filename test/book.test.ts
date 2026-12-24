import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { repo } from './repo.ts'
import { compileBook, editions } from '../src/book.ts'

const decision = [
  '## Round up a partial hour.',
  '',
  '- By Example',
  '- Source test',
  '- On 2026-12-24',
  '',
  '```ax',
  'meter.ts#charge(61)',
  'returns 2',
  '```',
  '',
].join('\n')
const meter = 'export function charge(minutes:number) {return Math.ceil(minutes/60)}'

test('view reads the sidecar without a root document and preserves a counterexample', async (t) => {
  const r = repo(t, { 'meter.ts': meter, 'meter.ax.mdx': decision })
  const cmd = ['view', '--build', '--json', '--run']
  const ok = await r.ax(cmd)
  assert.equal(ok.code, 0, ok.err)
  assert.equal(JSON.parse(ok.out).counts.pass, 1)
  r.put('meter.ts', meter.replace('ceil', 'floor'))
  const changed = await r.ax(cmd)
  assert.equal(changed.code, 1, changed.err)
  const get = () => JSON.parse(readFileSync(join(r.cwd, '.ax/book/ax-book.json'), 'utf8'))
  const b = get()
  assert.equal(b.root.title, 'shop')
  assert.equal(b.root.children[0].blocks[0].checks[0].got, '1')
  assert.equal(b.counts.fail, 1)
  assert.equal(b.sources[0].text, decision)
  r.put('meter.ts', '')
  assert.equal((await r.ax(cmd)).code, 3)
  assert.equal(get().counts.unknown, 1)
})
test('view is inert by default, encodes raw prose, and reports an unmatched test as unknown', async (t) => {
  const files = {
    'AX.mdx':
      '# Meter\n\n## Billing\n\n### Minutes\n\n`</script>`\n\n<Tests file="cost.test.ts" name="absent" />',
    'cost.test.ts':
      "import {writeFileSync} from 'node:fs';writeFileSync('ran','yes');import {test} from 'node:test';test('real',()=>{})",
  }
  const r = repo(t, files)
  const result = await r.ax(['view', '--json'])
  assert.equal(result.code, 0, result.err)
  assert.equal(JSON.parse(result.out).counts.idle, 1)
  assert.equal(existsSync(join(r.cwd, 'ran')), false)
  const html = readFileSync(join(r.cwd, '.ax/book/index.html'), 'utf8')
  assert.equal(html.match(/<\/script>/g)?.length, 2)
  const b = await compileBook(r.cwd, files, true)
  assert.equal(existsSync(join(r.cwd, 'ran')), true)
  assert.equal(b.counts.unknown, 1)
  assert.equal(b.root.children[0].children[0].id, 'minutes')
  await assert.rejects(compileBook(r.cwd, { 'AX.mdx': '# Meter\n\n{2+2}' }), /Unsupported/)
})
test('a trace projects only the requested array and checks the actual terminal state', async () => {
  const files = {
    'AX.mdx':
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
  assert.equal((await compileBook('.', { 'AX.mdx': files['AX.mdx'] }, true)).counts.unknown, 1)
})
test('only changes to an authored tier or its source produce history, independent of runs', async () => {
  const files = {
    'AX.mdx':
      '# Meter\n\nWe round up.\n\n<Why>Part of an hour counts.</Why>\n\n<How>Use the next integer.</How>\n\n<Code src="meter.ts#charge" />',
    'meter.ts': meter,
    'meter.ax.mdx': decision,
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
      ['meter-ax-mdx', 'how', 'updated', ['code']],
    ],
  )
  files['AX.mdx'] = files['AX.mdx'].replace('hour counts', 'hour still counts')
  const why = await compileBook('.', files)
  assert.deepEqual(
    editions(why.root, 'later', { ...next, history: log })[2].changes.map((c) => c.tier),
    ['why'],
  )
})

test('plain Markdown needs no additional views and shell instructions stay in the book', async () => {
  const { root, counts } = await compileBook('.', {
    'AX.mdx': '# A\n\n## One\n\nUse this.\n\n```sh\nnode example.ts\n```',
  })
  assert.deepEqual(
    root.children[0].blocks.map((b) => b.tier),
    ['what', 'what'],
  )
  assert.equal(root.children[0].bindings, undefined)
  assert.equal(counts.pass, 0)
})
test('derive a decision table and code reference, embedding the declaration only on request', async () => {
  const files = { 'meter.ts': meter, 'meter.ax.mdx': decision }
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
  const files = { 'meter.ts': meter, 'meter.ax.mdx': decision }
  const before = await compileBook('.', files, true)
  const later = async (s: string, code = meter) => {
    const next = await compileBook('.', { 'meter.ts': code, 'meter.ax.mdx': s }, true)
    return editions(next.root, 'next', before)
      .at(-1)!
      .changes.flatMap((c) => c.kinds)
  }
  assert.deepEqual(await later(decision.replace('Round up', 'Bill for')), ['text'])
  assert.deepEqual(await later(decision.replace('returns 2', 'returns 3')), ['rule', 'result'])
  assert.deepEqual(await later(decision, meter.replace('ceil', 'floor')), ['result', 'code'])
})

test('a heading linked to its original anchor keeps its history when renamed', async () => {
  const before = await compileBook('.', { 'AX.mdx': '# Rounds\n\n## Who goes first\n\nThe loser starts.' })
  const after = await compileBook('.', {
    'AX.mdx': '# Rounds\n\n## [Opening Move](#who-goes-first)\n\nThe loser starts.',
  })
  assert.equal(after.root.children[0].id, 'who-goes-first')
  assert.equal(after.root.children[0].title, 'Opening Move')
  assert.deepEqual(editions(after.root, 'later', before).at(-1)!.changes, [
    { id: 'who-goes-first', title: 'Opening Move', tier: 'what', kinds: ['text'], action: 'updated' },
  ])
  for (const id of ['map', 'rounds', 'a/b', 'x%22', '']) {
    await assert.rejects(
      compileBook('.', { 'AX.mdx': '# Rounds\n\n## [Opening Move](#' + id + ')' }),
      /anchor/,
    )
  }
  const ordinary = await compileBook('.', { 'AX.mdx': '# Rounds\n\n## Summary\n\n## Summary' })
  assert.deepEqual(
    ordinary.root.children.map((s) => s.id),
    ['summary', 'summary-2'],
  )
})
