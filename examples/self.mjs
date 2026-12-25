// Reconstruct two bugs observed during development, with the same tests
// available on both sides. These are synthetic local commits, not upstream.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { faults } from '../scripts/faults.mjs'
mkdirSync('.jibe', { recursive: true })
const temp = mkdtempSync(resolve('.jibe/self-')),
  cwd = join(temp, 'ax-self')
mkdirSync(cwd)
const git = (...args) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
      GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
    },
  })
const commit = (message) => {
  git('add', 'src', 'test')
  git(
    '-c',
    'user.name=Local AX fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgSign=false',
    'commit',
    '-qm',
    message,
  )
}
try {
  git('init', '-q', '-b', 'main')
  for (const f of ['src', 'test']) cpSync(f, join(cwd, f), { recursive: true })
  for (const id of ['inputs.binding', 'scope.paths']) {
    const [file, s, t] = faults[id],
      path = join(cwd, 'src', file)
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replace(s, () => t),
    )
  }
  commit('Reconstructed faults in path and receiver matching')
  git('switch', '-qc', 'candidate')
  cpSync('src', join(cwd, 'src'), { recursive: true })
  commit('Self-check · Fix receiver aliases and test file detection')
  const jibe = resolve('bin/jibe')
  const out = resolve('examples/results/self.json')
  execFileSync(jibe, ['diff', 'main', '--json', '--out', out], { cwd, stdio: 'inherit' })
  const result = JSON.parse(readFileSync(out, 'utf8'))
  console.log(result.summary)
  for (const name of ['production', 'receiverMatches']) {
    const t = result.targets.find((t) => t.name === name)
    const witness = t?.samples.find((s) => s.origin === 'baseline' && s.result === 'different')
    if (!witness) throw Error('No baseline witness for ' + name)
    console.log(name, witness.args, witness.before, '→', witness.after)
  }
  execFileSync(jibe, ['bootstrap', '--report', out, '--out', 'bootstrap/self.md'])
} finally {
  rmSync(temp, { recursive: true, force: true })
}
