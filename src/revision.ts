import { execFileSync } from 'node:child_process'

// main... means the commit where this work left main, as it does in git diff.
// A branch name can't contain two dots, so this never hides a real one.
export const refName = (ref: string) => ref.replace(/\.\.\.(HEAD)?$/, '')

// Every command finds its base here, so main... means the same in all of them.
export function baseCommit(cwd: string, ref: string) {
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const name = refName(ref)
  const commit = git('rev-parse', '--verify', '--end-of-options', name + '^{commit}')
  return name === ref ? commit : git('merge-base', commit, 'HEAD')
}
