// Write site/principles.md, the version of the page for sending to agents.
//   node scripts/site-markdown.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const home = 'https://diwank-memstore.github.io/ax/'
const site = join(import.meta.dirname, '../site')

export function markdown(html, ask) {
  const text = (part) =>
    part
      .replace(/<a href="([^"]+)">([^]*?)<\/a>/g, (_, to, name) => '[' + name + '](' + new URL(to, home) + ')')
      .replace(/<\/?em>/g, '*')
      .replace(/<\/?strong>/g, '**')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()
  const paragraphs = (part) => [...part.matchAll(/<p(?: id="[^"]+"| class="(?:practice|subtitle)")?>([^]*?)<\/p>/g)].map((m) => text(m[1]))
  const intro = html.slice(html.indexOf('<header>'), html.indexOf('</header>'))
  const out = [
    '# Principles of Agent Experience',
    'If someone sent you this, use the principles that fit the task you were given. They don’t widen its scope. The page for people is at ' + home + '.',
    ...paragraphs(intro),
  ]
  const body = html.slice(html.indexOf('</nav>'), html.indexOf('<section class="comments">'))
  // The same labels that the stylesheet shows: A, A1, A2, B and so on.
  let part = 64
  let count = 0
  for (const [, name, section, prose, id, article] of body.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>([^]*?)(?=<article|<hr)|<article id="([^"]+)">([^]*?)<\/article>/g)) {
    if (section) {
      count = 0
      const label = name === 'why-new-principles' ? '' : String.fromCharCode(++part) + '. '
      out.push('## ' + label + text(section), ...paragraphs(prose))
    } else out.push('### ' + String.fromCharCode(part) + ++count + '. ' + text(article.match(/<h3><a[^>]*>([^<]+)</)[1]), ...paragraphs(article.split('<section class="evidence">')[0]), '<' + home + '#' + id + '>')
  }
  // Ask or Proceed has its own page. Here it comes after the principles.
  const row = (part) => '| ' + [...part.matchAll(/<t[hd][^>]*>([^]*?)<\/t[hd]>/g)].map((m) => text(m[1])).join(' | ') + ' |'
  const [top, ...rows] = [...ask.matchAll(/<tr>([^]*?)<\/tr>/g)].map((m) => row(m[1]))
  const page = ask.slice(ask.indexOf('<h1>'), ask.indexOf('<section class="comments">'))
  const [before, after] = page.split(/<table>[^]*<\/table>/)
  const example = after.match(/<blockquote>([^]*?)<\/blockquote>/)
  out.push('## Ask or Proceed', ...paragraphs(before), [top, '| --- | --- |', ...rows].join('\n'))
  out.push('A good question looks like this:', '> ' + text(example[1]), '<' + home + 'ask.html>')
  out.push('## More', ...paragraphs(html.slice(html.indexOf('<footer>'))))
  return out.join('\n\n') + '\n'
}

if (import.meta.main) writeFileSync(join(site, 'principles.md'), markdown(readFileSync(join(site, 'index.html'), 'utf8'), readFileSync(join(site, 'ask.html'), 'utf8')))
