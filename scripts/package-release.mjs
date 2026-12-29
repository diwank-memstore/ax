// Build release assets from a trusted Git commit, including for a dirty checkout.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const [revision, directory, ...extra] = process.argv.slice(2)
if (!revision || !directory || extra.length) {
  throw Error('Usage: node scripts/package-release.mjs <revision> <output-directory>')
}

const repo = resolve(import.meta.dirname, '..')
function git(...args) {
  return execFileSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' } }).trim()
}

const commit = git('rev-parse', '--verify', '--end-of-options', revision + '^{commit}')
const timestamp = git('show', '-s', '--format=%cI', commit)
const output = resolve(directory)
mkdirSync(dirname(output), { recursive: true })
const stage = mkdtempSync(join(dirname(output), '.ax-release-'))

try {
  const sums = []
  function archive(name, tree, paths) {
    const path = join(stage, name)
    // Git otherwise uses the current time for a tree such as <commit>:skills.
    git('archive', '--format=zip', '-9', '--mtime=' + timestamp, '--output=' + path, tree, '--', ...paths)
    const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
    sums.push(digest + '  ' + name)
  }

  archive('ax-plugin.zip', commit, [
    'plugin.json', '.claude-plugin', '.agents/plugins',
    'skills', 'hooks', 'bin', 'src', 'reader', 'site/fonts',
    'package.json', 'package-lock.json', 'LICENSE',
  ])
  for (const skill of ['ax', 'slim']) archive(skill + '.zip', commit + ':skills', [skill])

  writeFileSync(join(stage, 'SHA256SUMS'), sums.join('\n') + '\n')
  // Publish all four files together. On POSIX a rename can replace an empty
  // directory, but fails if a concurrent build has already filled it.
  renameSync(stage, output)
  console.log('Packaged ' + commit + ' in ' + output)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
