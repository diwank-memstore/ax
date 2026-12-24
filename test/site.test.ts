import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')
const html = read('site/index.html')
const guide = read('docs/agent-experience.md')
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1])
const slug = (name: string) => name.toLowerCase().replaceAll(' ', '-')
const names = all(guide, /^## \d+\. (.+)$/gm)

test('The site covers the same principles as the guide and says what the guide calls each one', () => {
  assert.equal(names.length, 23)
  const articles = html.split('<article id="').slice(1)
  const shown = articles.map((a) => [a.slice(0, a.indexOf('"')), a.match(/agent-experience\.md#([^"]+)">([^<]+)</)?.slice(1)])
  const expected = names.map((name, i) => [slug(name), [i + 1 + '-' + slug(name), name]])
  assert.deepEqual(shown.sort(), expected.sort())
})

test('The site calls a principle untested exactly when the guide does', () => {
  const row = guide.match(/^\| ([\d–, ]+) \| \*\*Untested/m)
  assert(row, 'Expected the untested row in “Evidence so far”')
  const untested = row[1].split(', ').flatMap((part) => {
    const [from, to = from] = part.split('–').map(Number)
    return names.slice(from - 1, to).map(slug)
  })
  const shown = html
    .split('<article id="')
    .slice(1)
    .filter((s) => s.includes('We haven’t tested this one.'))
    .map((s) => s.slice(0, s.indexOf('"')))
  assert.deepEqual(shown.sort(), untested.sort())
})

test('The contents list every section and title in page order', () => {
  const outline = html.slice(html.indexOf('<nav class="outline"'), html.indexOf('</nav>'))
  const pairs = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => [m[1], m[2]])
  const headings = pairs(html, /<h[23](?: id=|><a href=)"#?([^"]+)">([^<]+)</g)
  assert.equal(headings.length, names.length + 6)
  assert.deepEqual(pairs(outline, /href="#([^"]+)">([^<]+)</g), headings)
})

test('Links within the site lead somewhere', () => {
  for (const id of all(html, /href="#([^"]+)"/g)) assert(html.includes('id="' + id + '"'), id)
  const files = [
    ...all(html, /(?:href|src)="(?!https?:|data:|#)([^"]+)"/g),
    ...all(read('site/style.css'), /url\('([^']+)'\)/g),
  ]
  assert(files.length >= 5)
  for (const file of files) assert(existsSync(join(root, 'site', file)), file)
})

test('The Markdown and offline UX guides include each principle in order', () => {
  const md = read('docs/ux-to-ax.md')
  const links = all(md, /^\| \[.+?\]\(agent-experience\.md#([^)]+)\) \|/gm)
  assert.deepEqual(links, names.map((name, i) => i + 1 + '-' + slug(name)))
  const offline = all(read('docs/ux-to-ax.html'), /<div class="principle"><b>([^<]+)<\/b>/g)
  assert.deepEqual(offline, names)
})
