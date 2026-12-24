// Write site/principles.md, the version of the page for sending to agents.
//   node scripts/site-markdown.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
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
  const bullets = (list) => [...list.matchAll(/<li>([^]*?)<\/li>/g)].map((m) => '- ' + text(m[1])).join('\n')
  const intro = html.slice(html.indexOf('<header>'), html.indexOf('</header>'))
  const out = [
    '# Principles of Agent Experience',
    'If someone sent you this, use the principles that fit the task you were given. They don’t widen its scope. The page for people is at ' + home + '.',
    ...intro.split(/(<ul>[^]*?<\/ul>)/).flatMap((part) => part.startsWith('<ul>') ? bullets(part) : paragraphs(part)),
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
  const page = ask.slice(ask.indexOf('<h1>'), ask.indexOf('<section class="comments">'))
  out.push('## Ask or Proceed')
  for (const [, tag, body] of page.matchAll(/<(p|h2|table|blockquote)(?: id="[^"]+")?>([^]*?)<\/\1>/g)) {
    if (tag === 'table') {
      const [header, ...rows] = [...body.matchAll(/<tr>([^]*?)<\/tr>/g)].map((m) =>
        [...m[1].matchAll(/<t[hd][^>]*>([^]*?)<\/t[hd]>/g)].map((c) => text(c[1])),
      )
      out.push([header, header.map(() => '---'), ...rows].map((cells) => '| ' + cells.join(' | ') + ' |').join('\n'))
    } else out.push((tag === 'h2' ? '### ' : tag === 'blockquote' ? '> ' : '') + text(body))
  }
  out.push('<' + home + 'ask.html>')
  out.push('## More', ...paragraphs(html.slice(html.indexOf('<footer>'))))
  return out.join('\n\n') + '\n'
}

// An installer copies just skills/ax. Keep each topic readable on its own.
export function skillReferences(md) {
  const files = {}
  for (const part of md.split(/^## /m)) {
    const title = part.split('\n', 1)[0]
    if (!/^[A-E]\. /.test(title) && title !== 'Ask or Proceed') continue
    const name = title.replace(/^[A-E]\. /, '').toLowerCase().replaceAll(' ', '-')
    const body = part
      .replace(/^### /gm, '## ')
      .replace(/^<https:\/\/.+>\n\n?/gm, '')
      .replace(/\[([^\]]+)\]\(https:\/\/[^)]+\)/g, '$1')
    files[name + '.md'] = '# ' + body.trimEnd() + '\n'
  }
  return files
}

if (import.meta.main) {
  const md = markdown(readFileSync(join(site, 'index.html'), 'utf8'), readFileSync(join(site, 'ask.html'), 'utf8'))
  writeFileSync(join(site, 'principles.md'), md)
  const references = join(site, '../skills/ax/references')
  mkdirSync(references, { recursive: true })
  for (const [file, body] of Object.entries(skillReferences(md))) writeFileSync(join(references, file), body)
}
