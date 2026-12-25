import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'

// @ts-expect-error The script is plain JavaScript.
import { markdown, skillReferences } from '../scripts/site-markdown.mjs'
// @ts-expect-error The script is plain JavaScript.
import { files as evidenceFiles } from '../scripts/site-evidence.mjs'
// @ts-expect-error The script is plain JavaScript.
import { passages } from '../scripts/site-comments.mjs'

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const html = read('site/index.html')
const evidence = read('site/evidence.html')
const guide = read('docs/agent-experience.md')
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1])
const slug = (anchor: string) => anchor.replace(/^\d+-/, '')
// Each principle in the guide has the anchors that old links use, then a label, a title and a claim.
const guided = [...guide.matchAll(/((?:<a id="[^"]+"><\/a>\n)+)\n### ([A-E]\d)\. (.+)\n\n\*\*(.+)\*\*\n/g)].map((m) => ({
  anchor: all(m[1], /id="([^"]+)"/g)[0],
  label: m[2],
  title: m[3],
  claim: m[4],
}))

const articles = html.split('<article id="').slice(1).map((a) => a.slice(0, a.indexOf('</article>')))
const ids = articles.map((a) => a.slice(0, a.indexOf('"')))
// One row of the afterword's table for each principle in the guide.
const rows = [...evidence.matchAll(/<th scope="row"><a href="\.\/#([^"]+)">([^<]+)<[^]*?agent-experience\.md#([^"]+)">([^<]+)<[^]*?data-label="Status">([^<]+)</g)]

test('The guide has the same principles as the page, with the same labels and claims', () => {
  const page = all(read('site/principles.md'), /^### ([A-E]\d\. .+\n\n.+)$/gm)
  assert.deepEqual(guided.map((g) => g.label + '. ' + g.title + '\n\n' + g.claim), page)
  assert.deepEqual(guided.map((g) => slug(g.anchor)), ids)
  assert.equal(ids.length, 15)
  assert(guide.includes('same fifteen principles') && html.includes('fifteen principles'))
  const groups = ['Discovery', 'Specification', 'Change', 'Verification', 'Continuity']
  assert.deepEqual(all(guide, /^## [A-E]\. (.+)$/gm), groups)
  assert.deepEqual(all(read('site/principles.md'), /^## [A-E]\. (.+)$/gm), groups)
  assert.equal(all(guide, /^(\*\*To test it:\*\*)/gm).length, ids.length)
})

test('The afterword lists every principle and links to its entry in the guide', () => {
  assert.deepEqual(rows.map((r) => r.slice(1, 5)), guided.map((g) => [slug(g.anchor), g.title, g.anchor, g.label]))
})

test('Links to principles by their old names still work', () => {
  // Some of these have been dropped. Their links lead to the section they were in.
  const names = 'defaults locality actionable-feedback discrimination recoverability handoff independent-verification composition familiarity persistence disclosure interaction-economy epistemic-independence discovery-and-applicability authority locality-of-uncertainty latitude budget proxies toolmaking institutional-memory decision-context reconsideration taste-by-example'
  for (const [i, name] of names.split(' ').entries()) {
    assert(guide.includes('<a id="' + (i + 1) + '-' + name + '"></a>'), name)
    assert(html.includes('id="' + name + '"'), name)
  }
})

test('Each principle has one example, one explanation and the marks of its stories', () => {
  const { topics } = JSON.parse(read('docs/evidence/stories.json')) as { topics: { id: string; kind: string; label?: string; name: string; claim: string }[] }
  // The stories were judged against these words. If a claim changes, judge them again before changing it here.
  const studied = topics.filter((t) => t.kind === 'principle')
  assert.deepEqual(studied.map((t) => [t.label, t.name, t.claim, t.id]), guided.map((g, i) => [g.label, g.title, g.claim, ids[i]]))
  for (const [i, article] of articles.entries()) {
    const [closed, rest] = article.split('<div>')
    const [opened, stories] = rest.split('<section class="evidence">')
    assert.equal(all(closed, /(<p[ >])/g).length, 2, ids[i])
    assert.equal(all(closed, /(<p class="practice">\s*<em>In practice:<\/em>)/g).length, 1, ids[i])
    assert.equal(all(opened, /(<p[ >])/g).length, 1, ids[i])
    assert.equal(all(closed, /(<span class="spark")/g).length, 1, ids[i])
    assert.equal(all(stories, /(<p[ >])/g).length, 2, ids[i])
    assert(stories.includes('href="stories/' + ids[i] + '.html"'), ids[i])
  }
})

test('The Markdown version matches the page', () => {
  const md = read('site/principles.md')
  assert.equal(md, markdown(html, read('site/ask.html')), 'Run node scripts/site-markdown.mjs')
  assert.equal(all(md, /^### ([A-E]\d\. .+)$/gm).length, ids.length)
  const labels = [3, 3, 3, 3, 3].flatMap((n, i) => Array.from({ length: n }, (_, j) => 'ABCDE'[i] + (j + 1)))
  assert.deepEqual(all(md, /^### (\w+)\./gm), labels)
  const intro = md.split('## Why We Need New Principles')[0]
  assert.deepEqual(all(intro, /^- \*\*([^.]+)\.\*\*/gm), ['Verification', 'Reversibility'])
  assert.equal(all(md, /^(\*In practice:\*)/gm).length, ids.length)
  assert(!/<(?!https:)|&\w+;/.test(md), 'Expected no HTML')
})

test('The copy for agents includes when to ask, what can proceed and both decision tables', () => {
  const ask = read('site/principles.md').split('## Ask or Proceed\n')[1].split('\n## More')[0]
  assert.match(ask, /^### Timely Decisions$/m)
  assert.match(ask, /^### Contained Uncertainty$/m)
  assert.match(ask, /^\| --- \| --- \|$/m)
  assert.match(ask, /^\| --- \| --- \| --- \|$/m)
  assert.match(ask, /^> .*monthly.*yearly/m)
})

test('Installing just skills/ax gives an agent every principle, example and decision table', () => {
  const dir = 'skills/ax/'
  const skill = read(dir + 'SKILL.md')
  assert.match(skill, /^---\nname: ax\ndescription: .+\n---\n/)
  const links = all(skill, /\]\((references\/[\w-]+\.md)\)/g)
  const page = read('site/principles.md')
  const files = skillReferences(page)
  assert.deepEqual(links, Object.keys(files).map((file) => 'references/' + file))
  assert.deepEqual(readdirSync(join(root, dir, 'references')).sort(), Object.keys(files).sort())
  for (const [file, body] of Object.entries(files))
    assert.equal(read(dir + 'references/' + file), body, 'Run node scripts/site-markdown.mjs')
  const installed = links.map((link) => read(dir + link)).join('\n')
  const entries = /^#{2,3} ([A-E]\d\. .+\n\n.+\n\n\*In practice:\* .+)$/gm
  assert.deepEqual(all(installed, entries), all(page, entries), 'Run node scripts/site-markdown.mjs')
  assert.equal(all(installed, entries).length, ids.length)
  assert.deepEqual(all(installed, /^(\| .+)$/gm), all(page, /^(\| .+)$/gm))
  assert.match(installed, /^## Timely Decisions$/m)
  assert.match(installed, /^## Contained Uncertainty$/m)
})

test('The install dialog and README offer the same skill', () => {
  const command = 'npx skills add diwank-memstore/ax --skill ax'
  assert(html.includes('<code>' + command + '</code>'))
  assert(read('README.md').includes('\n' + command + '\n'))
  assert(html.includes('href="ax.zip" download'))
  assert(read('.github/workflows/pages.yml').includes('git archive --output=site/ax.zip HEAD:skills ax'))
})

test('The afterword calls a principle untested exactly when the guide does', () => {
  const evidence = guide.slice(guide.indexOf('### Evidence so far'), guide.indexOf('### Four kinds'))
  const tested = all(evidence, /^\| ([A-E]\d(?:, [A-E]\d)*) \|/gm).flatMap((labels) => labels.split(', '))
  assert.equal(tested.length, 2)
  assert.deepEqual(rows.filter((r) => r[5] !== 'Untested').map((r) => r[4]).sort(), tested.sort())
})

test('Every page has its own comment thread', () => {
  // Changing a term starts a new thread and leaves the old comments behind.
  const terms = { 'index.html': 'Principles of Agent Experience', 'evidence.html': 'Afterword', 'jibe.html': 'ax', 'ask.html': 'Ask or Proceed', 'stories.html': 'Stories and Studies' }
  for (const [page, term] of Object.entries(terms)) {
    assert.deepEqual(all(read('site/' + page), /class="giscus" data-term="([^"]+)"/g), [term])
    for (const script of ['comments.js', 'passages.js']) assert(read('site/' + page).includes(`<script src="${script}" type="module">`), page)
  }
})

test('The contents list every section and title in page order', () => {
  const outline = html.slice(html.indexOf('<nav class="outline"'), html.indexOf('</nav>'))
  const pairs = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => [m[1], m[2]])
  const headings = pairs(html, /<h[23](?: id=|><a href=)"#?([^"]+)">([^<]+)</g)
  assert.equal(headings.length, ids.length + 7)
  assert.deepEqual(pairs(outline, /href="#([^"]+)">([^<]+)</g), headings)
})

type Collected = { g?: string; p?: string[]; m?: string[]; th?: string[]; u: string; k: string; q: string; ck: boolean }
const collection: Collected[] = JSON.parse(read('site/collection/stories.json'))

test('The evidence on the site matches the stories it comes from', () => {
  for (const [path, text] of Object.entries(evidenceFiles())) assert.equal(read(path), text, path + ' is out of date. Run node scripts/site-evidence.mjs')
  type Story = { kind: string; title: string; quote: string; url: string }
  const { topics } = JSON.parse(read('docs/evidence/stories.json')) as { topics: { id: string; code?: string; agree?: string[]; stories?: Story[]; earlier?: { claim: string; stories: Story[] } }[] }
  // The first search used an earlier list. Keep its codes and what was compared with the model makers.
  assert.deepEqual(topics.filter((t) => t.agree).map((t) => t.code).sort(), 'A1 A2 A3 B1 B3 B4 C1 C3 D1 D2 D3 D4'.split(' '))
  // These were rewritten between the two searches, so their earlier stories are counted separately.
  assert.deepEqual(topics.filter((t) => t.earlier).map((t) => t.id).sort(), ['independent-verification', 'locality-of-uncertainty', 'persistence'])
  const pages = topics.filter((t) => t.stories)
  assert.deepEqual(readdirSync(join(root, 'site/stories')).sort(), pages.map((t) => t.id + '.html').sort())
  // The same stories as in the collection, which has each one's address and how it was sorted.
  const letters: Record<string, string> = { supports: 'yes', complicates: 'some', contradicts: 'no', adjacent: 'near', unprompted: 'yes' }
  for (const topic of pages)
    for (const story of [...topic.stories!, ...(topic.earlier?.stories ?? [])]) {
      assert(story.title && story.quote, topic.id)
      // A page can be sorted differently under two topics, so prefer its label under this one.
      const same = collection.filter((s) => s.u === story.url)
      const own = same.filter((s) => s.p?.includes(topic.id) || (topic.code && (s.g === topic.code || s.m?.includes(topic.code))))
      assert((own.length ? own : same).some((s) => letters[s.k] === story.kind), topic.id + ': ' + story.url)
    }
})

test('The collection of stories has what its page counts', () => {
  const page = read('site/collection/index.html')
  const total = collection.length.toLocaleString('en')
  assert(html.includes('<a href="collection/">' + total + ' stories</a>') && page.includes(total + ' stories about'))
  const codes = new Set(collection.flatMap((s) => s.g ?? []).filter((g) => /^[A-D]\d+$/.test(g)))
  assert.equal(codes.size, 14)
  assert(page.includes('only ' + collection.filter((s) => s.ck).length + ' of the ' + total + ' come from'))
  assert(collection.every((s) => s.u.startsWith('https://') && s.q))
  // Every story can be reached from a row.
  const rows = [...page.matchAll(/<details class="row" id="[^"]+"(?: data-p="([^"]+)")?(?: data-g="([^"]+)")?>/g)]
  const groups = page.slice(page.indexOf('const G='), page.indexOf(',$='))
  for (const s of collection)
    assert(rows.some(([, p, g]) => (g && (s.g === g || s.m?.includes(g))) || (p && s.p?.includes(p))) || s.th?.some((t) => groups.includes('"name": "' + t + '"')), s.u)
  for (const file of all(page, /url\((\.\.[^)]+)\)/g)) assert(existsSync(join(root, 'site/collection', file)), file)
})

test('Links within the site lead somewhere', () => {
  const files = all(read('site/style.css'), /url\('([^']+)'\)/g)
  const pages = ['index.html', 'evidence.html', 'jibe.html', 'ax.html', 'ask.html', 'stories.html', 'reading.html', 'makers.html', 'collection/index.html', ...readdirSync(join(root, 'site/stories')).map((file) => 'stories/' + file)]
  for (const page of pages)
    for (const link of all(read('site/' + page), /(?:href|src)="(?!https?:|data:)([^"]+)"/g)) {
      const [file, id] = link.split('#')
      const target = (file ? join(dirname(page), file) : page).replace(/^\.?\/?$|\/$/, '$&index.html').replace(/^\.\//, '')
      files.push(target)
      if (id) assert(read('site/' + target).includes('id="' + id + '"'), page + ': ' + link)
    }
  assert(files.length >= 5)
  for (const file of files) {
    // Pages builds this archive from the skill folder before it checks the links.
    if (file === 'ax.zip' && !existsSync(join(root, 'site', file))) assert(existsSync(join(root, 'skills/ax/SKILL.md')))
    else assert(existsSync(join(root, 'site', file)), file)
  }
  // These were sections of the first page, and other pages may still link to them.
  for (const id of ['ax', 'ask-or-proceed']) assert(html.includes('id="' + id + '"'), id)
  assert(read('site/jibe.html').includes('id="ask-or-proceed"'))
  // The tool's page moved when the tool was renamed.
  assert(read('site/ax.html').includes("location.replace('jibe.html' + location.hash)"))
})

test('The Markdown and offline UX guides include each principle in order', () => {
  const links = [...read('docs/ux-to-ax.md').matchAll(/^\| \[(.+?)\]\(agent-experience\.md#([^)]+)\) \|/gm)].map((m) => [m[1], m[2]])
  assert.deepEqual(links, guided.map((g) => [g.label + ' ' + g.title, g.anchor]))
  const offline = all(read('docs/ux-to-ax.html'), /<div class="principle"><b>([^<]+)<\/b>/g)
  assert.deepEqual(offline, guided.map((g) => g.label + ' ' + g.title))
})

test('Only visible comments that quote the page are shown beside it', () => {
  const comment = (body: string, bodyHTML: string, more = {}) => ({ body, bodyHTML, url: 'https://example.com', isMinimized: false, author: { login: 'reader' }, replies: { nodes: [] }, ...more })
  const quote = '<blockquote>\n<p>Some words</p>\n</blockquote>\n<p>Why?</p>'
  const thread = (title: string, category: string, nodes: object[]) => ({ title, category: { name: category }, comments: { nodes } })
  const reply = { bodyHTML: '<p>Because.</p>', url: 'https://example.com', isMinimized: false, author: null }
  const discussions = [
    thread('Page', 'Announcements', [comment('> Wrong thread', quote)]),
    thread('Page', 'General', [
      comment('> Some words\n\n<!-- on #defaults -->\n\nWhy?', quote, { replies: { nodes: [reply, { ...reply, isMinimized: true }] } }),
      comment('> Some words\n\nSpam', quote, { isMinimized: true }),
      comment('Nice page.', '<p>Nice page.</p>'),
    ]),
    thread('Page', 'General', [comment('> A later copy of the thread', quote)]),
    thread('Something else', 'General', [comment('> Not ours', quote)]),
  ]
  assert.deepEqual(passages(discussions, ['Page', 'Quiet page']), {
    Page: [{ on: 'defaults', by: 'reader', url: 'https://example.com', html: quote, replies: [{ by: 'ghost', url: 'https://example.com', html: '<p>Because.</p>' }] }],
  })
})
