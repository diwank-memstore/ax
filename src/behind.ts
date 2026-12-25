import { execFileSync } from 'node:child_process'
import type { Behind } from './model.ts'
import { comparable } from './paths.ts'

// jibe compares with the base exactly as it is. If the base has commits the
// checkout never had, someone else's newer change shows up as if this checkout
// had undone it. Find those files so the output can say so.
export function behind(cwd: string, base: string): Behind | undefined {
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 180_000_000,
    })
  const head = git('rev-parse', 'HEAD').trim()
  let mergeBase: string | null = null
  try {
    mergeBase = git('merge-base', base, head).trim()
  } catch (e) {
    // Exit 1 means no shared commit, for example in a shallow clone.
    if ((e as { status?: number }).status !== 1) throw e
  }
  if (mergeBase === base) return
  const commits = Number(git('rev-list', '--count', head + '..' + base))
  if (!mergeBase) return { commits, mergeBase, files: [] }
  const names = (...revs: string[]) =>
    git('diff', '--no-ext-diff', '--no-textconv', '--name-only', '--no-renames', '-z', ...revs, '--')
      .split('\0')
      .filter(Boolean)
  // A change the checkout already has, such as a cherry-pick, shows no difference.
  const differs = new Set(names(base))
  return { commits, mergeBase, files: names(mergeBase, base).filter((f) => differs.has(f)) }
}

// A difference can't show what this checkout changed if the base has newer code,
// or if a shallow clone hides whether it does.
export const newerCode = (b?: Behind) => !!b && (!b.mergeBase || b.files.some(comparable))
export const unproven = (ref: string) =>
  ref + " has newer code that could explain the difference, so this doesn't show that your change did."

export const some = (files: string[], n = 3) =>
  files.slice(0, n).join(', ') + (files.length > n ? ' and ' + (files.length - n) + ' more' : '')

export const describeNewer = (ref: string, files: string[]) =>
  'This may not be your change. ' + ref + ' has a newer ' + some(files) + '.'

export function describeBehind(ref: string, b?: Behind, files = b?.files ?? []): string[] {
  if (!b) return []
  if (!b.mergeBase)
    return [
      ref +
        " and your checkout share no commits here, so jibe can't tell newer work on " +
        ref +
        ' from your own changes.',
      'If this is a shallow clone, run git fetch --unshallow and try again.',
    ]
  if (!files.length) return []
  const one = b.commits === 1
  return [
    ref +
      ' has ' +
      b.commits +
      (one ? ' commit' : ' commits') +
      " your checkout doesn't have. " +
      (one ? 'It changes ' : 'They change ') +
      some(files) +
      ', so a difference there may not be your change.',
    'To compare only your own changes, use ' + b.mergeBase.slice(0, 9) + ' instead of ' + ref + '.',
  ]
}
