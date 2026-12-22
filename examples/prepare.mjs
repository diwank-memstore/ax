// Set up disposable detached history pairs without modifying any existing branch.
import { execFileSync } from 'node:child_process'
import { mkdirSync, existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const pairs = JSON.parse(readFileSync(new URL('pairs.json', import.meta.url), 'utf8'))
const root = resolve(process.argv[2] || 'runs')
const cache = process.argv[3] && resolve(process.argv[3])
for (const { name, repo, head, base } of pairs) {
  const dest = join(root, name)
  const github = 'https://github.com/' + repo + '.git'
  if (existsSync(dest)) throw Error('Choose a fresh destination. Already exists ' + dest)
  mkdirSync(dest, { recursive: true })
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: dest,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    }).trim()
  git('init', '-q', '-b', 'candidate')
  git('remote', 'add', 'origin', github)
  git('fetch', '-q', '--no-tags', '--depth=2', cache ? join(cache, repo.split('/')[1]) : 'origin', head)
  if (git('rev-parse', 'FETCH_HEAD') !== head || git('rev-parse', 'FETCH_HEAD^') !== base)
    throw Error('Unexpected history')
  git('branch', 'main', base)
  git('checkout', '-q', '-b', 'candidate', head)
  console.log(repo, dest, git('rev-parse', '--short', 'main'), '→', git('rev-parse', '--short', 'HEAD'))
}
