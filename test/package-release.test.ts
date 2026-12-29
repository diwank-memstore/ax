import { strict as assert } from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { repo } from './repo.ts'

test('Release archives use the named commit and publish only a complete set', (t) => {
  const marketplaces = ['.claude-plugin/marketplace.json', '.agents/plugins/marketplace.json']
  const paths = [
    ...marketplaces, 'plugin.json', '.claude-plugin/plugin.json', 'skills/ax/SKILL.md',
    'skills/slim/SKILL.md', 'hooks/stop.mjs', 'bin/jibe', 'src/cli.ts', 'reader/book.js', 'site/fonts/font',
    'package.json', 'package-lock.json', 'LICENSE', 'private-note.md',
  ]
  const { cwd, git, put, commit } = repo(t, {
    ...Object.fromEntries(paths.map(path => [path, 'release'])),
    'scripts/package-release.mjs': readFileSync(new URL('../scripts/package-release.mjs', import.meta.url), 'utf8'),
  })
  git('tag', '--no-sign', 'v1')
  commit({ 'skills/ax/SKILL.md': 'next release' })
  put('skills/ax/SKILL.md', 'uncommitted')
  const script = join(cwd, 'scripts/package-release.mjs')
  const parent = dirname(cwd)
  const build = (revision: string, output: string, tz = 'UTC') =>
    spawnSync(process.execPath, [script, revision, output], { cwd, env: { ...process.env, TZ: tz }, encoding: 'utf8' })
  const out = join(parent, 'assets')
  mkdirSync(out)
  const result = build('v1', out)
  assert.equal(result.status, 0, result.stderr)
  const extract = (zip: string, path: string) =>
    execFileSync('unzip', ['-p', join(out, zip), path], { encoding: 'utf8' })
  assert.equal(extract('ax.zip', 'ax/SKILL.md'), 'release')
  assert.equal(extract('ax-plugin.zip', 'skills/ax/SKILL.md'), 'release')
  assert.equal(extract('ax-plugin.zip', 'site/fonts/font'), 'release')
  assert.equal(extract('slim.zip', 'slim/SKILL.md'), 'release')
  const files = execFileSync('unzip', ['-Z1', join(out, 'ax-plugin.zip')], { encoding: 'utf8' }).split('\n')
  for (const marketplace of marketplaces) assert(files.includes(marketplace))
  assert(!files.includes('private-note.md'))

  const names = ['ax-plugin.zip', 'ax.zip', 'slim.zip']
  const sums = names.map(name => createHash('sha256').update(readFileSync(join(out, name))).digest('hex') + '  ' + name)
  const manifest = readFileSync(join(out, 'SHA256SUMS'), 'utf8')
  assert.equal(manifest, sums.join('\n') + '\n')
  const repeat = join(parent, 'repeat')
  assert.equal(build('v1', repeat, 'Pacific/Honolulu').status, 0)
  assert.equal(readFileSync(join(repeat, 'SHA256SUMS'), 'utf8'), manifest)

  assert.notEqual(build('HEAD', out).status, 0)
  for (const name of [...names, 'SHA256SUMS']) {
    assert.deepEqual(readFileSync(join(out, name)), readFileSync(join(repeat, name)))
  }
  git('rm', '-q', 'skills/slim/SKILL.md')
  commit({}, 'broken release')
  assert.notEqual(build('HEAD', join(parent, 'broken')).status, 0)
  assert(!readdirSync(parent).some(file => file === 'broken' || file.startsWith('.ax-release-')))
})
