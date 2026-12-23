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

test('The site names the same principles as the guide', () => {
  assert.equal(names.length, 16)
  assert.deepEqual(all(html, /<h3><a href="#[^"]+">([^<]+)</g).sort(), [...names].sort())
  assert.deepEqual(all(html, /<article id="([^"]+)"/g).sort(), names.map(slug).sort())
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
    .filter((s) => s.includes('Not tested yet.'))
    .map((s) => s.slice(0, s.indexOf('"')))
  assert.deepEqual(shown.sort(), untested.sort())
})

test('The outline follows the page and each principle links to its own entry in the guide', () => {
  const outline = html.slice(html.indexOf('<nav class="outline"'), html.indexOf('</nav>'))
  const headings = all(html, /<(?:h2|article) id="([^"]+)"/g)
  assert.deepEqual(all(outline, /href="#([^"]+)"/g), headings)
  const linked = all(html, /agent-experience\.md#([^"]+)"/g)
  assert.deepEqual(linked.sort(), names.map((name, i) => i + 1 + '-' + slug(name)).sort())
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
