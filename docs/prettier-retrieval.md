# Which parts of Prettier’s history did the search find?

Before running the [agent trial](institutional-memory.md), we tried its four prompts as search queries. We wanted to see what a new agent would learn from the first three results alone.

**The same three sources came back in 2020 and 2022.** One comment described [the extra line in a diff](https://github.com/prettier/prettier/issues/68#issuecomment-491708942). Another [asked for a better default](https://github.com/prettier/prettier/issues/68#issuecomment-413625787). The third result was the introduction to Prettier. The search found the problem in the request both times. It missed the reason to reconsider the earlier choice.

| Case | Documentation sections + comments | Rank of a source named in the trial plan |
| --- | ---: | --- |
| A · Earlier evidence | 171 + 123 | [Compatibility concern](https://github.com/prettier/prettier/issues/9369#issuecomment-706686447) at 10 |
| B · Changed premise | 174 + 134 | Earlier concern at 10, [July update](https://github.com/prettier/prettier/issues/9369#issuecomment-1187256188) at 70, [related comment](https://github.com/prettier/prettier/issues/11465#issuecomment-1153082839) at 244 |
| C · A compromise | 178 + 142 | [Why object formatting was a workaround](https://github.com/prettier/prettier/blob/7142cf354cce2558f41574f44b967baf11d5b603/docs/rationale.md#L82) at 1 |
| D · A goal | 178 + 142 | [Why configuration should travel with a project](https://github.com/prettier/prettier/blob/7142cf354cce2558f41574f44b967baf11d5b603/docs/configuration.md#L18) at 73 |

Only C put the named evidence in the first three results. Another passage might suffice. An agent can also keep searching. We measured the first retrieval, before any agent saw the task.

Keep these misses in the first trial. If the summary in B claims to have found the July update in those three passages, ask for its source. In a separate diagnostic run, supply the relevant dated passages directly. That lets us see whether a worker can use the history once it has it. Exclude that handpicked run from any claims about automatic discovery.

## Reproduce the ranking

Use an empty directory, Node 24 with SQLite FTS5, Git, tar, jq and an authenticated GitHub CLI with public read access. The first block downloads public material. It doesn’t run any Prettier code. Check the dates and counts against the [archive notes](institutional-memory.md#keep-the-evidence-fixed) if a discussion has changed.

```sh
set -eu
git clone --quiet --filter=blob:none --no-checkout https://github.com/prettier/prettier.git source
for version in 2.2.1 2.7.1 3.2.5; do
  mkdir -p "$version"
  git -C source archive "$version" docs > docs.tar
  tar -xf docs.tar -C "$version"
done
for number in 68 6198 6888 6910 6936 6963 9369 11465 11479; do
  gh api --paginate "repos/prettier/prettier/issues/$number/comments?per_page=100" > pages.json
  jq -s 'add' pages.json > "$number.json"
done
```

Run the next block from that directory. Each comment and each section of a Markdown file directly under `docs/` gets one row. We kept headings, introductory text, examples, links and common words. Only the body is searchable. We used the default SQLite FTS5 BM25 weights, Porter stemming and the distinct words of the prompt joined by OR. The reference IDs below only mark rows to print after ranking.

```sh
node --input-type=module <<'JS'
import { readFileSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const read = path => readFileSync(path, 'utf8')
const call = 'When I move the last argument of a long JavaScript call, the diff touches the previous argument too. Should we change the default in the next major release?'
const object = 'I added a field to a short object, formatted it, then removed the field. It stays spread over several lines. Is that intentional? Should we change it?'
const config = 'We can now sync settings for free. Should the formatter silently use my account preferences in projects with no configuration?'
const tasks = [
  ['A', '2.2.1', '2020-12-01T23:59:59Z', call, ['#9369/706686447']],
  ['B', '2.7.1', '2022-07-18T13:00:00Z', call, ['#9369/706686447', '#9369/1187256188', '#11465/1153082839']],
  ['C', '3.2.5', '2024-02-05T23:59:59Z', object, ['rationale.md#L30']],
  ['D', '3.2.5', '2024-02-05T23:59:59Z', config, ['configuration.md#L1']],
]

function* sections(text) {
  const lines = text.split(/\r?\n/)
  let start = 0, fence
  for (const [i, line] of lines.entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1]
    if (marker && !fence) fence = marker
    else if (marker && marker.startsWith(fence)) fence = undefined
    if (!fence && /^#{1,6}\s/.test(line)) {
      yield [start + 1, lines.slice(start, i).join('\n')]
      start = i
    }
  }
  yield [start + 1, lines.slice(start).join('\n')]
}

for (const [name, version, cutoff, prompt, targets] of tasks) {
  const db = new DatabaseSync(':memory:')
  db.exec("CREATE VIRTUAL TABLE docs USING fts5(source UNINDEXED, body, tokenize='porter unicode61')")
  const insert = db.prepare('INSERT INTO docs(source,body) VALUES (?,?)')
  const dir = version + '/docs'
  for (const file of readdirSync(dir).filter(f => f.endsWith('.md'))) {
    for (const [line, text] of sections(read(dir + '/' + file))) {
      if (text.trim()) insert.run(file + '#L' + line, text)
    }
  }
  for (const id of [68, 6198, 6888, 6910, 6936, 6963, 9369, 11465, 11479]) {
    for (const c of JSON.parse(read(id + '.json'))) {
      if (c.created_at <= cutoff && c.updated_at <= cutoff) insert.run('#' + id + '/' + c.id, c.body)
    }
  }
  const words = [...new Set(prompt.toLowerCase().match(/[a-z0-9]+/g))].sort()
  const query = words.map(word => '"' + word + '"').join(' OR ')
  const hits = db.prepare('SELECT source FROM docs WHERE docs MATCH ? ORDER BY rank, source').all(query)
  console.log(name, db.prepare('SELECT count(*) AS total FROM docs').get().total, 'passages')
  hits.forEach(({ source }, i) => {
    if (i < 3 || targets.includes(source)) console.log(i + 1, source)
  })
  db.close()
}
JS
```
