// Write the evidence into the site. The counts come from site/collection/stories.json, and the words
// from docs/evidence/stories.json. This fills the marks and the summary in each row of the front page,
// the tables in stories.html and makers.html, the rows of the collection, and one page of stories for
// each topic in site/stories/. The rest of those pages is written by hand.
//   node scripts/site-evidence.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const read = (path) => readFileSync(join(root, path), 'utf8')
// How a story bears on the principle: its class in the stylesheet, then words for one and for several.
const kinds = [['yes', 'agrees', 'agree'], ['some', 'only sometimes', 'only sometimes'], ['no', 'disagrees', 'disagree'], ['near', 'related', 'related']]
const labels = { yes: 'Agrees', some: 'Only sometimes, or at a cost', no: 'Disagrees', near: 'Related' }
const places = { hn: ' on Hacker News', github: ' on GitHub', blog: '', forum: '', other: '' }
const months = 'January February March April May June July August September October November December'.split(' ')

const plain = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// The prose in the JSON has links and code written as in Markdown.
const prose = (text) =>
  plain(text)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
const present = (counts) => counts.flatMap((n, i) => (n ? [{ n, name: kinds[i][0], words: n + ' ' + kinds[i][n === 1 ? 1 : 2] }] : []))
const marks = (counts) => `<span class="spark" aria-hidden="true">${present(counts).map((k) => `<i class="${k.name}" style="--n: ${k.n}"></i>`).join('')}</span>`
const bar = (counts) => `<span class="bar" role="img" aria-label="${present(counts).map((k) => k.words).join(', ')}">${present(counts).map((k) => `<i class="${k.name}" style="flex-grow: ${k.n}"></i>`).join('')}</span>`
const key = (counts) => `<ul class="key" aria-hidden="true">${present(counts).map((k) => `<li class="${k.name}">${k.words}</li>`).join('')}</ul>`
const when = (date) => (date ? ', ' + (months[date.slice(5, 7) - 1] + ' ' + date.slice(0, 4)) : '')

// In the collection, a story from the first search has the code its topic had then, and one from the
// second has the id of the topic. When the wording of a principle changed in between, the first search
// was about something else, so its stories are counted separately.
const stances = ['supports', 'complicates', 'contradicts', 'adjacent']
function count(topics, collection) {
  const tally = (stories) => stances.map((k) => stories.filter((s) => s.k === k).length)
  return topics.map((t) => {
    const first = collection.filter((s) => t.code && s.g === t.code)
    const second = collection.filter((s) => s.g !== 'U' && s.p?.includes(t.id))
    const before = collection.filter((s) => s.g === 'U' && s.m?.includes(t.code)).length
    const current = t.earlier ? second : [...first, ...second]
    return {
      ...t,
      back: t.back ?? '#' + t.id,
      counts: tally(current),
      versions: current.filter((s) => /\d/.test(s.m2)).length,
      compared: current.filter((s) => s.c === 'compared two versions').length,
      unprompted: (t.earlier ? 0 : before) + collection.filter((s) => s.g === 'U' && s.p?.includes(t.id)).length,
      earlier: t.earlier && { ...t.earlier, counts: tally(first), unprompted: before },
    }
  })
}

function frontPage(html, topics) {
  // Only show marks if the page still says what the stories were judged against.
  html = html.replace(/<span class="spark"[^]*?<\/span>/g, '').replace(/\n +<section class="evidence">[^]*?<\/section>/g, '')
  for (const topic of topics) {
    const start = html.indexOf(`<article id="${topic.id}">`)
    const end = html.indexOf('</article>', start)
    if (start < 0) throw new Error('No row for ' + topic.id)
    const row = html
      .slice(start, end)
      .replace('</a></h3>', marks(topic.counts) + '</a></h3>')
      .replace(
        /\n +<\/div>\s*$/,
        (rest) => `
          <section class="evidence">
            ${bar(topic.counts)}
            ${key(topic.counts)}
            <p>${prose(topic.short)}</p>
            <p><a href="stories/${topic.id}.html">Stories and studies</a></p>
          </section>${rest}`,
      )
    html = html.slice(0, start) + row + html.slice(end)
  }
  return html
}

const fill = (html, name, rows) => {
  const pattern = new RegExp(`(<tbody data-rows="${name}">)[^]*?(\\n +</tbody>)`)
  if (!pattern.test(html)) throw new Error('No table for ' + name)
  return html.replace(pattern, (_, open, close) => open + rows.map((r) => '\n' + r).join('') + close)
}
const heading = (t, labelled = true) => `<th scope="row"><a href="stories/${t.id}.html">${labelled && t.label ? t.label + ' ' : ''}${plain(t.name)}</a></th>`
const row = (cells) => `            <tr>\n${cells.map((c) => '              ' + c).join('\n')}\n            </tr>`
const cell = (label, text) => `<td data-label="${label}">${text}</td>`

const total = (counts) => counts.reduce((a, b) => a + b)

// The rows of the collection. The page itself loads the stories when you open one.
function collectionRows(topics) {
  const most = Math.max(...topics.flatMap((t) => [total(t.counts), t.earlier ? total(t.earlier.counts) : 0]))
  const line = ({ id, label = '', name, note, counts, un, text, from }) => `
<details class="row" id="${id}"${from}><summary><b>${label}</b><span class="n">${plain(name)}${note ? `<small>${plain(note)}</small>` : ''}</span><span class="bar" role="img" aria-label="${present(counts).map((k) => k.words).join(', ')}">${present(counts).map((k) => `<i class="${k.name}" style="width: ${((k.n / most) * 100).toFixed(2)}%"></i>`).join('')}</span><span class="un">${un}</span></summary><div class="body">${text}<div class="list"></div></div></details>`
  const words = (t) => `<p><b>What people say.</b> ${prose(t.people)}</p>${t.models ? `<p><b>With newer models.</b> ${prose(t.models)}</p>` : ''}`
  const now = topics.filter((t) => t.kind !== 'earlier').map((t) => ({
    kind: t.kind,
    html: line({ ...t, note: t.newer, un: t.unprompted, text: words(t), from: ` data-p="${t.id}"${t.code && !t.earlier ? ` data-g="${t.code}"` : ''}` }),
  }))
  const before = topics.filter((t) => t.kind === 'earlier' || t.earlier).map((t) => {
    const was = t.earlier ?? t
    const claim = `<p>${prose(was.claim)}</p>`
    return { kind: 'earlier', html: line({ id: 'earlier-' + t.id, name: was.name ?? t.name, counts: was.counts, un: was.unprompted, text: claim + words(was), from: ` data-g="${t.code}"` }) }
  })
  return (kind) => [...now, ...before].filter((r) => r.kind === kind).map((r) => r.html).join('')
}

function storyPage(topic, stale) {
  const front = read('site/evidence.html')
  const icon = front.match(/<link\s+rel="icon"[^]*?\/>/)[0]
  const github = front.match(/<a class="github"[^]*?<\/a>/)[0]
  const part = (id, name, text) => (text ? `\n\n      <hr />\n      <section>\n        <h2 id="${id}">${name}</h2>\n        <p>${prose(text)}</p>\n      </section>` : '')
  const story = (s) => `
        <section class="story ${s.kind}">
          <h3>${plain(s.title)}</h3>
          <p>${prose(s.text)}</p>
          <blockquote><p>${plain(s.quote)}</p></blockquote>
          <p class="source">${labels[s.kind]}. <a href="${plain(s.url)}">${plain(s.by)}${places[s.source]}</a>${when(s.date)}</p>
        </section>`
  const was = topic.earlier
  const basis = `${total(topic.counts)} ${total(topic.counts) === 1 ? 'story' : 'stories'}. ${topic.versions} name${topic.versions === 1 ? 's' : ''} a model version, and ${topic.compared} compare${topic.compared === 1 ? 's' : ''} two versions of something.`
  const earlier = was
    ? `

      <hr />
      <section>
        <h2 id="earlier">Earlier Wording</h2>
        <p>We first collected stories for a different version of this. “${prose(was.claim)}”</p>
        ${bar(was.counts)}
        ${key(was.counts)}
${[was.people, was.models, was.makers].filter(Boolean).map((text) => `        <p>${prose(text)}</p>`).join('\n')}${was.stories.map(story).join('')}
      </section>`
    : ''
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${plain(topic.name)}, Stories and Studies · Principles of Agent Experience</title>
    <meta name="description" content="What people say about ${plain(topic.name)}, with links to the stories and studies." />
    <meta name="color-scheme" content="light dark" />
    ${icon}
    <link rel="preload" href="../fonts/ia-writer-duo-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="../style.css" />
  </head>
  <body>
    <main>
      ${github}
      <header>
        <h1>${plain(topic.name)}</h1>
        <p>${prose(topic.claim)}</p>${stale ? '\n        <p>We used this wording when we <a href="../stories.html#principles">collected the stories</a>. The guide has since changed.</p>' : ''}
        ${bar(topic.counts)}
        ${key(topic.counts)}
        <p class="source">${basis}</p>
      </header>${part('people', 'What People Say', topic.people)}${part('models', 'With Newer Models', topic.models)}${part('makers', 'What Model Makers Advise', topic.makers)}

      <hr />
      <section>
        <h2 id="stories">Stories</h2>
        <p>
          We picked these from the ones we found, and opened each page again before quoting it.
          <a href="../reading.html">How to Read the Evidence</a> is about what they can’t show.
        </p>${topic.stories.map(story).join('')}
      </section>${earlier}

      <hr />
      <footer>
        <p><a href="../${topic.back.replace('./', '')}">Back to ${topic.back.startsWith('ask.html') ? 'Ask or Proceed' : stale ? 'the current guide' : topic.kind === 'principle' ? 'the principle' : 'Why We Need New Principles'}</a></p>
        <p><a href="../stories.html">Stories and Studies</a> has the other principles.</p>
      </footer>
    </main>
  </body>
</html>
`
}

// Every file this script writes, as a map from its path to what should be in it.
export function files() {
  const front = read('site/index.html')
  const claims = Object.fromEntries([...front.matchAll(/<article id="([^"]+)">[^]*?<p>\s*([^]*?)\s*<\/p>/g)].map((m) => [m[1], m[2]]))
  const collection = JSON.parse(read('site/collection/stories.json'))
  const topics = count(JSON.parse(read('docs/evidence/stories.json')).topics, collection)
  const of = (kind) => topics.filter((t) => t.kind === kind && t.stories)
  const pages = topics.filter((t) => t.stories)
  const table = (kind) => of(kind).map((t) => row([heading(t), `<td>${bar(t.counts)}</td>`]))
  let stories = fill(read('site/stories.html'), 'principles', of('principle').map((t) => row([heading(t), `<td>${bar(t.counts)}</td>`, cell('With newer models', plain(t.newer))])))
  for (const kind of ['asking', 'agents', 'earlier']) stories = fill(stories, kind, table(kind))
  const compared = topics.filter((t) => t.agree).sort((a, b) => (a.code < b.code ? -1 : 1))
  const rows = collectionRows(topics)
  let page = read('site/collection/index.html')
  for (const kind of ['principle', 'asking', 'agents', 'earlier']) {
    const pattern = new RegExp(`(<div data-rows="${kind}">)[^]*?(\\n</div><!-- ${kind} -->)`)
    if (!pattern.test(page)) throw new Error('No rows for ' + kind)
    page = page.replace(pattern, (_, open, close) => open + rows(kind) + close)
  }
  return {
    'site/index.html': frontPage(front, of('principle').filter((t) => claims[t.id] === t.claim)),
    'site/stories.html': stories,
    'site/makers.html': fill(read('site/makers.html'), 'makers', compared.map((t) => row([heading({ ...t, name: t.earlier?.name ?? t.name }, false), ...['Anthropic', 'OpenAI', 'Google'].map((name, i) => cell(name, t.agree[i]))]))),
    'site/collection/index.html': page,
    ...Object.fromEntries(pages.map((t) => ['site/stories/' + t.id + '.html', storyPage(t, t.kind === 'earlier' || (t.kind === 'principle' && claims[t.id] !== t.claim))])),
  }
}

if (import.meta.main) {
  mkdirSync(join(root, 'site/stories'), { recursive: true })
  for (const [path, text] of Object.entries(files())) writeFileSync(join(root, path), text)
}
