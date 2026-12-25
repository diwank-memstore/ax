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
    [
      { id: 'r0', observation: 'The icon is SVG.', where: 'page.html:2' },
      { id: 'r1', observation: 'The label is still there.', where: '' },
    ],
    [pick],
  ])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.equal(draft.incomplete, false)
  assert.equal(seen.length, 4)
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
  const { request, seen } = stub([
    [rules[1]],
    ['approval'],
    [{ id: 'r0', observation: 'Unchanged.', where: '' }],
    [pick],
  ])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.equal(draft.incomplete, true)
  assert.deepEqual(
    draft.skipped.map((s) => s.file),
    ['.private', 'huge'],
  )
  assert.match(describeSlim(draft), /^Incomplete draft/m)
  assert.match(renderSlim(draft), /<h1>Incomplete review draft/)
  assert.deepEqual(draft.untracked, ['untracked.md'])
  assert.ok(seen.some((s) => s.includes('<svg')))
  assert.ok(seen.every((s) => !s.includes('never upload') && !s.includes('.private')))
  assert.deepEqual(draft.included, ['page.html'])
})

test('The CLI previews a tracked change without sending code or running it', async (t) => {
  const { put, jibe } = repo(t, { 'page.js': 'before\n' })
  put('page.js', 'throw Error("must not run")\n')
  const result = await jibe(['slim', 'HEAD', '--goal', goal, '--json'])
  assert.equal(result.code, 0)
  assert.equal(JSON.parse(result.out).stats.calls, 0)
  assert.doesNotMatch(result.out, /must not run/)
  assert.equal((await jibe(['slim', 'HEAD', '--run', '--goal', goal])).code, 2)
})

test('Clauses of one sentence share a heading. Source and request text stay inert.', async (t) => {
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
  const { jibe, put } = repo(t, initial)
  put('page.html', patch)
  const r = await jibe(['slim', 'HEAD', '--goal', '-', '--json'], goal + '\nLater, change the size.')
  assert.equal(r.code, 0)
  assert.equal(JSON.parse(r.out).goal, goal + '\nLater, change the size.')
  assert.equal((await jibe(['slim', 'HEAD', '--goal', '-'], '  ')).code, 2)
})

test('A patch that makes a reserved decision asks for approval, and one that leaves it alone does not', async (t) => {
  const { cwd, put } = repo(t, initial)
  put('page.html', patch)
  const words = 'Ask me about the label. Ask me about the header. Ask me about the size.'
  const reserved = ['label', 'header', 'size'].map((s) => ({
    quote: 'Ask me about the ' + s + '.',
    condition: 'Ask before changing the ' + s + '.',
  }))
  const { request, seen } = stub([
    reserved,
    ['approval', 'approval', 'approval'],
    [
      { id: 'r0', observation: 'The label changed from Old to Copy.', where: 'page.html:3' },
      { id: 'r1', observation: 'The header is the same.', where: '' },
      { id: 'r2', observation: 'The size was removed.', where: 'removed' },
    ],
    [],
  ])
  const draft = await slim(cwd, 'HEAD', words, true, 'test', request)
  assert.ok(seen[2].includes('Ask before changing the label.') && seen[2].includes('+3 Copy'))
  const text = describeSlim(draft)
  assert.match(text, /^Approval needed · “Ask me about the label\.”\n  The label changed from Old to Copy\. \[page\.html:3\]/m)
  assert.match(text, /^Approval requested · “Ask me about the header\.”\n  No change found · /m)
  // Nothing in the added lines can show a removal, so say that nobody checked it.
  assert.match(text, /^Approval requested · “Ask me about the size\.”\n  Not checked · /m)
  assert.doesNotMatch(text, /The size was removed/)
  assert.equal(draft.incomplete, true)
  assert.ok(text.indexOf('Approval needed') < text.indexOf('Approval requested'))
  assert.match(renderSlim(draft), /<b>Approval needed<\/b>/)
})

test('A step that fails partway leaves none of its results in the draft', async (t) => {
  const { cwd, put } = repo(t, initial)
  put('page.html', patch)
  const two = [rules[0], { quote: 'Ask me about the label.', condition: 'Keep the label.' }]
  const answers = [
    { id: 'r0', observation: 'Half a result.', where: 'page.html:2' },
    { id: 'r9', observation: 'Unknown row.', where: 'page.html:2' },
  ]
  const halfway = stub([two, ['requirement', 'requirement'], answers, [pick]])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', halfway.request)
  assert.equal(draft.incomplete, true)
  for (const text of [describeSlim(draft), renderSlim(draft)]) {
    assert.doesNotMatch(text, /Half a result|No evidence in this patch/)
    assert.match(text, /Not checked · Use a PNG icon/)
    assert.match(text, /Incomplete/)
  }
  // Without a role, nobody knows whether the owner was unclear.
  const unclassified = await slim(cwd, 'HEAD', goal, true, 'test', stub([two]).request)
  assert.match(describeSlim(unclassified), /^Not classified · /m)
  assert.doesNotMatch(describeSlim(unclassified), /^Unclear/m)
})

test('Keys and tokens stay local, whatever the file is called', async (t) => {
  // Joined here so that this file can still be reviewed.
  const key = (body: string) =>
    ['-----BEGIN OPENSSH PRIVATE', ' KEY-----\n', 'a\n'.repeat(9), body, '\n', 'b\n'.repeat(9)].join('')
  const names = ['id_rsa', 'deploy/id_ed25519', 'service-account.json', 'prod-service-account-2.json', 'tokens.json', 'cert.pfx']
  const texts: Record<string, (s: string) => string> = {
    'notes.txt': key, // the changed line is far from the header
    'config.ts': (s) => 'export const id = "' + 'AKIA' + 'ABCDEFGHIJKLMNOP"\n// ' + s + '\n',
    'deploy.sh': (s) => 'TOKEN=' + 'ghp_' + 'a1'.repeat(18) + '\n# ' + s + '\n',
  }
  const plain = ['src/token.ts', 'src/tokenizer.ts', 'src/service-account.ts', 'keyboard.json']
  const all = (s: string): Record<string, string> =>
    Object.fromEntries([
      ...[...names, ...plain].map((n) => [n, s + ' ' + n + '\n']),
      ...Object.entries(texts).map(([n, f]) => [n, f(s + ' ' + n)]),
    ])
  const { cwd, put } = repo(t, all('old'))
  for (const [name, text] of Object.entries(all('changed'))) put(name, text)
  const { request, seen } = stub([[], []])
  const draft = await slim(cwd, 'HEAD', goal, true, 'test', request)
  assert.ok(seen.length)
  for (const name of [...names, ...Object.keys(texts)]) {
    assert.ok(seen.every((s) => !s.includes('changed ' + name)), name + ' was sent')
    assert.ok(draft.skipped.some((s) => s.file === name), name + ' is missing from the report')
  }
  // Ordinary source with a similar name still gets a review.
  for (const name of plain) assert.ok(seen.some((s) => s.includes('changed ' + name)), name + ' was withheld')
})
