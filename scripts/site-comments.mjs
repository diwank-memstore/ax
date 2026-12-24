// Write site/passages.json: the comments that start with a quote, which site/passages.js shows beside
// the text they quote. The Pages workflow runs this when the site is published or someone comments.
//   GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/name node scripts/site-comments.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const QUERY = `query ($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    discussions(first: 50, orderBy: { field: CREATED_AT, direction: ASC }) {
      totalCount
      nodes {
        title
        category { name }
        comments(last: 100) {
          totalCount
          nodes {
            body bodyHTML url isMinimized author { login }
            replies(last: 50) { totalCount nodes { bodyHTML url isMinimized author { login } } }
          }
        }
      }
    }
  }
}`

const entry = ({ bodyHTML, url, author }) => ({ by: author?.login ?? 'ghost', url, html: bodyHTML })

/** The quoted comments for each page, by the page's data-term. Leaves out anything hidden on GitHub. */
export function passages(discussions, terms) {
  const threads = terms.map((term) => {
    const thread = discussions.find((d) => d.title === term && d.category.name === 'General')
    const quoted = (thread?.comments.nodes ?? []).filter((c) => !c.isMinimized && c.bodyHTML.trimStart().startsWith('<blockquote'))
    return [
      term,
      quoted.map((c) => ({
        on: c.body.match(/<!-- on #([\w-]+) -->/)?.[1],
        ...entry(c),
        replies: c.replies.nodes.filter((r) => !r.isMinimized).map(entry),
      })),
    ]
  })
  return Object.fromEntries(threads.filter(([, list]) => list.length))
}

if (import.meta.main) {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) throw new Error('Set GITHUB_TOKEN and GITHUB_REPOSITORY.')
  const [owner, name] = GITHUB_REPOSITORY.split('/')
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + GITHUB_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { owner, name } }),
  })
  const result = await response.json()
  if (!response.ok || result.errors) throw new Error(`GitHub answered ${response.status}: ${JSON.stringify(result.errors ?? result)}`)
  const { discussions } = result.data.repository
  // One request covers this many. Say so when something was left out.
  if (discussions.totalCount > 50) console.warn(`Read only the first 50 of ${discussions.totalCount} discussions.`)
  for (const { title, comments } of discussions.nodes) {
    if (comments.totalCount > 100) console.warn(`Read only the last 100 of ${comments.totalCount} comments on "${title}".`)
    for (const { url, replies } of comments.nodes) if (replies.totalCount > 50) console.warn(`Read only the last 50 of ${replies.totalCount} replies to ${url}.`)
  }
  const site = join(import.meta.dirname, '../site')
  const pages = readdirSync(site).filter((file) => file.endsWith('.html'))
  const terms = pages.flatMap((file) => readFileSync(join(site, file), 'utf8').match(/(?<=class="giscus" data-term=")[^"]+/) ?? [])
  const found = passages(discussions.nodes, terms)
  writeFileSync(join(site, 'passages.json'), JSON.stringify(found) + '\n')
  console.log(`Read ${discussions.nodes.length} discussions. ${Object.values(found).flat().length} comments quote a passage.`)
}
