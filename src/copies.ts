import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'

type Copies = {
  base: string
  root: string
  at: string
  before: string
  after: string
  files: string[]
  baseOverlay: string[]
  changedOverlay: string[]
  hook: string
  temp: string
  deps: string[]
  notes: string[]
}

// Hold one revision of the whole test tree fixed while varying the source.
// Use a private index so deleted and untracked helpers follow their tests.
export async function withCopies<T>(
  cwd: string,
  ref: string,
  overlay: (file: string) => boolean,
  compare: (copies: Copies) => Promise<T>,
  source: 'checkout' | 'base' = 'checkout',
): Promise<T> {
  const git = (args: string[], env = {}, input?: string) =>
    execFileSync('git', args, {
      cwd,
      env: { ...process.env, ...env },
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: 180_000_000,
    }).toString()
  const root = realpathSync(git(['rev-parse', '--show-toplevel']).trimEnd())
  const base = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).trim()
  const list = (...args: string[]) => git(['-C', root, 'ls-files', '-z', ...args]).split('\0')
  const candidates = new Set(list('-co', '--exclude-standard').filter(Boolean))
  const deps = list('-oi', '--exclude-standard', '--directory')
    .map((p) => p.replace(/\/$/, ''))
    .filter((p) => basename(p) === 'node_modules')
  for (const path of candidates) {
    if (
      basename(path) === 'node_modules' &&
      lstatSync(join(root, path), { throwIfNoEntry: false })?.isSymbolicLink()
    ) {
      deps.push(path)
      candidates.delete(path)
    }
  }
  // Skip intermediate links, because a sandbox may expose only the final
  // directory. Leave a dangling link as it is.
  const installed = (dep: string) => {
    const path = join(root, dep)
    return existsSync(path) ? realpathSync(path) : path
  }
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'jibe-compare-')))
  const before = join(temp, 'before'),
    after = join(temp, 'after')
  try {
    mkdirSync(before)
    mkdirSync(after)
    const env = { GIT_INDEX_FILE: join(temp, 'index') }
    git(['-C', root, 'read-tree', base], env)
    const baseOverlay = git(['-C', root, 'ls-files', '-z'], env).split('\0').filter(overlay)
    const changedOverlay =
      source === 'base'
        ? []
        : [
            ...new Set(
              [
                ...list('-o', '--exclude-standard'),
                ...git([
                  '-C',
                  root,
                  'diff',
                  '--no-ext-diff',
                  '--no-textconv',
                  '--name-only',
                  '--no-renames',
                  '-z',
                  base,
                  '--',
                ]).split('\0'),
              ].filter((f) => f && overlay(f)),
            ),
          ].sort()
    if (baseOverlay.length) {
      const input = baseOverlay.join('\0') + '\0'
      if (source === 'checkout')
        git(['-C', root, 'update-index', '--force-remove', '-z', '--stdin'], env, input)
      else git(['-C', root, 'checkout-index', '-z', '--stdin', '--prefix=' + after + '/'], env, input)
    }
    git(['-C', root, 'checkout-index', '-a', '--prefix=' + before + '/'], env)

    const files: string[] = []
    for (const file of candidates) {
      if (source === 'base' && overlay(file)) continue
      const from = join(root, file)
      const stat = lstatSync(from, { throwIfNoEntry: false })
      if (!stat?.isFile() && !stat?.isSymbolicLink()) continue
      files.push(file)
      for (const tree of overlay(file) ? [before, after] : [after]) {
        const to = join(tree, file)
        // A base symlink must never redirect writes outside a disposable copy.
        const parent = dirname(to)
        mkdirSync(parent, { recursive: true })
        if (realpathSync(parent) !== parent) throw Error('Linked directory in comparison path: ' + file)
        if (stat.isSymbolicLink()) symlinkSync(readlinkSync(from), to)
        else copyFileSync(from, to)
      }
    }
    for (const tree of [before, after])
      for (const dep of deps) {
        const to = join(tree, dep)
        const parent = dirname(to)
        mkdirSync(parent, { recursive: true })
        if (realpathSync(parent) !== parent) throw Error('Linked dependency directory: ' + dep)
        // Git already wrote a link tracked in the base, which may point somewhere
        // else. Unlink it only after the check above, so the removal stays inside
        // the copy. A tracked directory is source, so let symlinkSync reject it.
        if (lstatSync(to, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(to)
        symlinkSync(installed(dep), to)
      }
    const hook = join(temp, 'hook.mjs')
    writeFileSync(hook, guard(root, temp))
    const at = relative(root, realpathSync(cwd))
    const notes = deps.length ? ['Both sides used the dependencies installed in this checkout.'] : []
    const found = deps.map(installed)
    return await compare({
      base,
      root,
      at,
      before,
      after,
      files,
      baseOverlay,
      changedOverlay,
      hook,
      temp,
      deps: found,
      notes,
    })
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

const guard = (root: string, temp: string) => `import { registerHooks } from 'node:module'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = ${JSON.stringify(root + '/')}
const copies = ${JSON.stringify(temp + '/')}
registerHooks({
  // TypeScript sources often name their compiled neighbour, './x.js' for x.ts.
  resolve(name, context, next) {
    try {
      return next(name, context)
    } catch (e) {
      if (!/^\\.\\.?\\/.*\\.[mc]?js$/.test(name)) throw e
      return next(name.replace(/js$/, 'ts'), context)
    }
  },
  load(url, context, next) {
    if (url.startsWith('file:')) {
      const path = fileURLToPath(url)
      if (path.startsWith(root) && !path.startsWith(copies) && !path.slice(root.length).includes('node_modules/'))
        appendFileSync(process.env.JIBE_LEAKS, path.slice(root.length) + '\\n')
      if (process.env.JIBE_LOADED && path.startsWith(copies))
        appendFileSync(process.env.JIBE_LOADED, path.slice(copies.length) + '\\n')
    }
    return next(url, context)
  },
})
`
