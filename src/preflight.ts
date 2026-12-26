import { spawnSync } from 'node:child_process'
import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { KnownError, program } from './errors.ts'
import { nearest } from './nearest-option.ts'
import { refName } from './revision.ts'

// Check what we can before running code or paying for a model call.
// Git's messages are matched below, so ask for them in English.
const git = (cwd: string, ...args: string[]) =>
  spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } })
const commit = (cwd: string, ref: string) =>
  git(cwd, 'rev-parse', '--verify', '--quiet', '--end-of-options', ref + '^{commit}').status === 0

export function checkRepository(cwd: string) {
  const { status, error, stdout, stderr } = git(cwd, 'rev-parse', '--show-toplevel')
  if (error) throw new KnownError('Could not start git. Install it, or add it to your PATH.')
  if (status === 0) return stdout.trimEnd()
  if (stderr.includes('not a git repository'))
    throw new KnownError(
      "This folder isn't in a Git repository, and " +
        program +
        ' needs one.\nGo to the project you want to check and try again.',
    )
  // Git explains the rest well, such as a repository that belongs to someone else.
  throw new KnownError("Git can't use this folder. " + stderr.trim())
}

export function checkRevision(cwd: string, ref: string) {
  checkRepository(cwd)
  if (!commit(cwd, 'HEAD'))
    throw new KnownError('This branch has no commits yet. Make a first commit and try again.')
  const name = refName(ref)
  if (commit(cwd, name)) {
    if (name === ref || git(cwd, 'merge-base', name, 'HEAD').status !== 1) return
    throw new KnownError(
      name +
        " and your checkout share no commits here, so jibe can't tell where your own changes start.\n" +
        'If this is a shallow clone, run git fetch --unshallow and try again.',
    )
  }
  const range = name.match(/^(.*?)\.\.+(.*)$/)
  const one = range && (range[1] || range[2])
  if (one)
    throw new KnownError(
      program +
        " always compares with your checkout, so it takes one revision and not '" +
        ref +
        "'.\nUse " +
        one +
        '... for only your own changes, or ' +
        one +
        ' to compare with it as it is now.',
    )
  const refs = ['refs/heads', 'refs/remotes', 'refs/tags']
  const names = git(cwd, 'for-each-ref', '--format=%(refname:short)', ...refs)
    .stdout.split('\n')
    .filter(Boolean)
  // A fresh clone often has origin/main and no main of its own.
  const close = names.find((n) => n.endsWith('/' + name)) ?? nearest(name, names)
  throw new KnownError(
    "Git can't find a branch, tag or commit called '" +
      (name || ref) +
      "' here." +
      (close ? ' Did you mean ' + close + ref.slice(name.length) + '?' : '') +
      '\nRun git branch --all to list the branches, or git fetch to get new ones.',
  )
}

// A decision names its files from the top of the repository, wherever you run jibe.
export function checkSource(root: string, path: string) {
  if (!existsSync(join(root, path)))
    throw new KnownError('There is no ' + path + ' in this repository. Give the path from its top folder.')
}

// Nothing would ever check a decision about a misspelled function. A new one can
// still get its decision first, so refuse only a name that looks like a slip.
// Otherwise return what is missing.
export function checkCall(root: string, id: string) {
  const [path, name] = id.split('#')
  const missing = (said: string, typed: string, names: string[], kind: string) => {
    const close = nearest(typed, names)
    if (!close) return said
    throw new KnownError(
      said + ' Did you mean ' + close + '?\nTo record a decision about a new ' + kind + ', create it first.',
    )
  }
  if (!existsSync(join(root, path))) {
    const args = ['ls-files', '-co', '--exclude-standard', '-z', '--', '*' + extname(path)]
    const { stdout } = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 180_000_000 })
    const files = stdout.split('\0').filter(Boolean)
    return missing('There is no ' + path + ' in this repository.', path, files, 'file')
  }
  const source = readFileSync(join(root, path), 'utf8')
  // A file can export a name in many ways, and all but export * mention it.
  if (/\bexport\s*\*/.test(source) || source.split(/[^\w$]+/).includes(name)) return
  const names = source.matchAll(/\bexport\s+(?:async\s+)?(?:function\s*\*?|const|let)\s*([\w$]+)/g)
  return missing(path + ' has no function called ' + name + '.', name, [...names].map((m) => m[1]), 'function')
}

// Look without opening the file, so a run that fails leaves an old report alone.
export function checkOutput(option: string, path: string, folder = false) {
  const given = '--' + option + ' ' + path
  const full = resolve(path)
  const isFolder = (p: string) => statSync(p).isDirectory()
  const found = existsSync(full)
  if (found && isFolder(full) !== folder)
    throw new KnownError(
      given + (folder ? ' is a file. Give a folder.' : ' is a folder. Add a file name to it.'),
    )
  let at = found ? full : dirname(full)
  // jibe view creates the folders it needs. Other reports need theirs to exist.
  while (folder && !existsSync(at)) at = dirname(at)
  if (!found && !(existsSync(at) && isFolder(at)))
    throw new KnownError(
      "Can't write " +
        given +
        '. There is no folder ' +
        (folder ? at : dirname(path)) +
        '.\nCreate it first, or choose another path.',
    )
  try {
    accessSync(at, constants.W_OK)
  } catch {
    throw new KnownError("Can't write " + given + '. Check the permissions, or choose another path.')
  }
}
