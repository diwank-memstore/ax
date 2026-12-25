import test from 'node:test'
import assert from 'node:assert/strict'
import { slim, describeSlim, renderSlim } from '../src/slim.ts'
import { repo } from './repo.ts'

function stub(steps: unknown[][]) {
  const seen: string[] = []
  const request: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body))
    seen.push(JSON.stringify(body))
    const rows = steps.shift()
    if (!rows) throw Error('Unexpected request')
    if (String(url).endsWith('/decisions'))
      return Response.json({
        answers: rows.map((choice, i) => ({ type: 'choice', name: 'q' + i, choice, confidence: 0.9 })),
      })
    return Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ rows }),
            },
          ],
        },
      ],
    })
  }
  return { seen, request }
}
const pick = {
  question: 'Which label survives?',
  actual: 'Copy remains available.',
  alternative: 'Only show the icon.',
  where: 'page.html:2, page.html:3',
}
const initial = { 'page.html': 'Header\nOld\n' }
const patch = 'Header\n<svg/>\nCopy\n'
const goal = 'Change the icon to PNG. Ask me about the label. You decide the size.'
const rules = [
  { quote: 'Change the icon to PNG.', condition: 'Use a PNG icon.' },
  { quote: 'Ask me about the label.', condition: 'Ask before choosing a label.' },
  { quote: 'You decide the size.', condition: 'Implementer chooses the size.' },
]

test('Authority sees only the request. The patch can contradict one requirement without settling the rest.', async (t) => {
  const { cwd, put } = repo(t, initial)
  put('page.html', patch)
  const { request, seen } = stub([
    rules,
    ['requirement', 'approval', 'delegated'],
    [{ id: 'r0', observation: 'The icon is SVG.', where: 'page.html:2' }],
    [pick],
    ['open'],
  ])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.equal(draft.incomplete, false)
  assert.equal(seen.length, 5)
  assert.ok(seen.slice(0, 2).every((s) => !s.includes('<svg')))
  assert.ok(seen[2].includes('<svg'))
  assert.ok(!seen[2].includes('You decide the size.'))
  assert.ok(!seen[3].includes('PNG'))
  assert.deepEqual(
    draft.rules.map((r) => r.role),
    ['requirement', 'approval', 'delegated'],
  )
  assert.equal(draft.picks[0].line, '<svg/>\nCopy')
  const text = describeSlim(draft)
  assert.match(text, /Ask me about the label/)
  assert.ok(text.indexOf('Approval requested') < text.indexOf('Check ·'))
  assert.match(text, /The icon is SVG/)
  assert.doesNotMatch(text, /Only show the icon/)
  assert.match(renderSlim(draft), /Only show the icon/)
})

test('An invented grant and a citation to unchanged context cannot become evidence', async (t) => {
  const { cwd, put } = repo(t, initial)
  put('page.html', patch)
  const { request, seen } = stub([
    [...rules.slice(0, 1), { quote: 'Anything goes.', condition: 'Proceed.' }],
    ['requirement'],
    [{ id: 'r0', observation: 'PNG approved.', where: 'page.html:1' }],
    [{ ...pick, where: 'page.html:999' }],
  ])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.equal(draft.incomplete, true)
  assert.equal(draft.rules.length, 1)
  assert.deepEqual(draft.rules[0].locations, [])
  assert.equal(draft.rules[0].observation, undefined)
  assert.equal(draft.picks.length, 0)
  assert.equal(seen.length, 4)
})

test('Missing model access, malformed answers and outages leave explicit gaps', async (t) => {
  const { cwd, put } = repo(t, initial)
  put('page.html', patch)
  const { request, seen } = stub([rules, ['requirement']])
  const dry = await slim(cwd, 'HEAD', goal, false, 'test', request)
  assert.equal(dry.incomplete, false)
  assert.match(describeSlim(dry), /No semantic review ran/)
  const offline = await slim(cwd, 'HEAD', goal, true, '', request)
  assert.equal(offline.incomplete, true)
  assert.equal(seen.length, 0)
  const partial = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.equal(partial.incomplete, true)
  assert.ok(partial.rules.every((r) => !r.role))
  assert.match(describeSlim(partial), /Could not finish/)
})

test('Hidden files, large patches and untracked files stay local and visible in coverage', async (t) => {
  const { cwd, put } = repo(t, { ...initial, '.private': 'a', huge: 'a' })
  put('.private', 'never upload this')
  put('untracked.md', 'never upload this')
  put('huge', 'never upload this'.repeat(5000))
  put('page.html', patch)
  const { request, seen } = stub([[rules[1]], ['approval'], [pick], ['open']])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.equal(draft.incomplete, true)
  assert.deepEqual(
    draft.skipped.map((s) => s.file),
    ['.private', 'huge'],
  )
  assert.deepEqual(draft.untracked, ['untracked.md'])
  assert.ok(seen.some((s) => s.includes('<svg')))
  assert.ok(seen.every((s) => !s.includes('never upload') && !s.includes('.private')))
  assert.deepEqual(draft.included, ['page.html'])
})

test('The CLI previews a tracked change without sending code or running it', async (t) => {
  const { put, ax } = repo(t, { 'page.js': 'before\n' })
  put('page.js', 'throw Error("must not run")\n')
  const result = await ax(['slim', 'HEAD', '--goal', goal, '--json'])
  assert.equal(result.code, 0)
  assert.equal(JSON.parse(result.out).stats.calls, 0)
  assert.doesNotMatch(result.out, /must not run/)
  assert.equal((await ax(['slim', 'HEAD', '--run', '--goal', goal])).code, 2)
})

test('A question stays visible if a second model would accept the change. Source and request text stay inert.', async (t) => {
  const { cwd, put } = repo(t, initial)
  put('page.html', 'Header\n</pre><script>oops()</script>\nCopy\n')
  const words = 'Allow <menu> and keep the old behavior.'
  const { request } = stub([
    [
      { quote: 'Allow <menu>', condition: 'Allows a menu.' },
      { quote: words, condition: 'Keeps the old behavior.' },
    ],
    ['requirement', 'requirement'],
    [
      { id: 'r1', observation: 'The old label is absent.', where: 'page.html:3' },
      { id: 'r0', observation: 'Check the menu.', where: 'page.html:2' },
    ],
    [pick],
    ['specified'],
  ])
  const draft = await slim(cwd, 'HEAD', words, true, 'test', request)
  const html = renderSlim(draft)
  assert.equal(draft.rules[0].observation, 'Check the menu.')
  assert.equal(draft.rules[1].observation, 'The old label is absent.')
  assert.equal(html.match(/<h2><b>Check/g)?.length, 1)
  assert.doesNotMatch(html, /<script>|<menu>/)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /Which label survives/)
  assert.match(describeSlim(draft), /The old label is absent/)
})

test('A request from stdin is preserved and incompatible commands are rejected', async (t) => {
  const { ax, put } = repo(t, initial)
  put('page.html', patch)
  const r = await ax(['slim', 'HEAD', '--goal', '-', '--json'], goal + '\nLater, change the size.')
  assert.equal(r.code, 0)
  assert.equal(JSON.parse(r.out).goal, goal + '\nLater, change the size.')
  assert.equal((await ax(['slim', 'HEAD', '--goal', '-'], '  ')).code, 2)
})
