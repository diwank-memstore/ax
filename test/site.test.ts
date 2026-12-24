import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

// @ts-expect-error The script is plain JavaScript.
import { markdown } from '../scripts/site-markdown.mjs'

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const html = read('site/index.html')
const evidence = read('site/evidence.html')
const guide = read('docs/agent-experience.md')
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1])
const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-')
const names = all(guide, /^## \d+\. (.+)$/gm)

const articles = html.split('<article id="').slice(1).map((a) => a.slice(0, a.indexOf('</article>')))
const ids = articles.map((a) => a.slice(0, a.indexOf('"')))
// One row of the afterword's table for each principle in the guide.
const rows = [...evidence.matchAll(/<th scope="row"><a href="\.\/#([^"]+)">([^<]+)<[^]*?agent-experience\.md#([^"]+)">([^<]+)<[^]*?data-label="Status">([^<]+)</g)]

test('The afterword lists every principle in the guide and says what the guide calls each one', () => {
  assert.equal(names.length, 24)
  const expected = names.map((name, i) => [slug(name), i + 1 + '-' + slug(name), name])
  assert.deepEqual(rows.map((r) => [r[1], r[3], r[4]]).sort(), expected.sort())
})

test('Every principle has a row on the site, and only decision context shares one', () => {
  assert.deepEqual([...ids, 'decision-context'].sort(), names.map(slug).sort())
  assert(articles[ids.indexOf('latitude')].includes('id="decision-context"'))
  for (const [, id, title] of rows) {
    const row = articles[ids.indexOf(id === 'decision-context' ? 'latitude' : id)]
    assert(row.includes('>' + title + '</a></h3>'), id)
  }
  assert(html.includes('What follows are twenty-three principles') && ids.length === 23)
})

test('Every row has a claim, one example and one paragraph', () => {
  for (const [i, article] of articles.entries()) {
    const [closed, opened] = article.split('<div>')
    assert.equal(all(closed, /(<p[ >])/g).length, 2, ids[i])
    assert.equal(all(closed, /(<p class="practice">\s*<em>In practice:<\/em>)/g).length, 1, ids[i])
    assert.equal(all(opened, /(<p[ >])/g).length, 1, ids[i])
  }
})

test('The Markdown version matches the page', () => {
  const md = read('site/principles.md')
  assert.equal(md, markdown(html), 'Run node scripts/site-markdown.mjs')
  assert.equal(all(md, /^### (.+)$/gm).length, ids.length)
  const labels = [4, 7, 5, 7].flatMap((n, i) => Array.from({ length: n }, (_, j) => 'ABCD'[i] + (j + 1)))
  assert.deepEqual(all(md, /^### (\w+)\./gm), labels)
  assert.equal(all(md, /^(\*In practice:\*)/gm).length, ids.length)
  assert(!/<(?!https:)|&\w+;/.test(md), 'Expected no HTML')
})

test('The afterword calls a principle untested exactly when the guide does', () => {
  const row = guide.match(/^\| ([\d–, ]+) \| \*\*Untested/m)
  assert(row, 'Expected the untested row in “Evidence so far”')
  const untested = row[1].split(', ').flatMap((part) => {
    const [from, to = from] = part.split('–').map(Number)
    return names.slice(from - 1, to).map(slug)
  })
  const shown = rows.filter((r) => r[5] === 'Untested').map((r) => r[1])
  assert.deepEqual(shown.sort(), untested.sort())
})

test('The contents list every section and title in page order', () => {
  const outline = html.slice(html.indexOf('<nav class="outline"'), html.indexOf('</nav>'))
  const pairs = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => [m[1], m[2]])
  const headings = pairs(html, /<h[23](?: id=|><a href=)"#?([^"]+)">([^<]+)</g)
  assert.equal(headings.length, ids.length + 5)
  assert.deepEqual(pairs(outline, /href="#([^"]+)">([^<]+)</g), headings)
})

test('Links within the site lead somewhere', () => {
  const files = all(read('site/style.css'), /url\('([^']+)'\)/g)
  for (const page of ['index.html', 'evidence.html', 'ax.html'])
    for (const link of all(read('site/' + page), /(?:href|src)="(?!https?:|data:)([^"]+)"/g)) {
      const [file, id] = link.split('#')
      const target = file === './' ? 'index.html' : file || page
      files.push(target)
      if (id) assert(read('site/' + target).includes('id="' + id + '"'), page + ': ' + link)
    }
  assert(files.length >= 5)
  for (const file of files) assert(existsSync(join(root, 'site', file)), file)
  // These were sections of the first page, and other pages may still link to them.
  for (const id of ['ax', 'ask-or-proceed']) assert(html.includes('id="' + id + '"'), id)
})

test('The Markdown and offline UX guides include each principle in order', () => {
  const md = read('docs/ux-to-ax.md')
  const links = all(md, /^\| \[.+?\]\(agent-experience\.md#([^)]+)\) \|/gm)
  assert.deepEqual(links, names.map((name, i) => i + 1 + '-' + slug(name)))
  const offline = all(read('docs/ux-to-ax.html'), /<div class="principle"><b>([^<]+)<\/b>/g)
  assert.deepEqual(offline, names)
})
