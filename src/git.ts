import { usable } from './paths.ts'
import { behind } from './behind.ts'
import { execFileSync } from 'node:child_process'
import { readFileSync, lstatSync } from 'node:fs'
import { basename, join } from 'node:path'
export type Files = Record<string, string>
const sizeLimit = 1_500_000
const zeros = (s: string) => s.split('\0').filter(Boolean)
export function snapshot(cwd: string, ref: string) {
  const run = (args: string[], input?: string) =>
    execFileSync('git', args, { cwd, input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 180_000_000 })
  const read = (...args: string[]) => run(args).toString().trimEnd()
  const base = read('rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
  const head = read('rev-parse', 'HEAD')
  const root = read('rev-parse', '--show-toplevel')
  const git = (...args: string[]) => run(['-C', root, ...args]).toString()
  const tracked = zeros(
    git('diff', '--no-ext-diff', '--no-textconv', '--name-only', '--no-renames', '-z', base, '--'),
  )
  const others = zeros(git('ls-files', '-z', '--others', '--exclude-standard'))
  const changed = [...new Set([...tracked, ...others])].sort()
  const dirty =
    others.length > 0 ||
    git('diff', '--no-ext-diff', '--no-textconv', '--name-only', head, '--').length > 0
  const before: Files = Object.create(null)
  const skip: string[] = []
  const paths = zeros(git('ls-tree', '-r', '-z', '-l', base)).flatMap((row) => {
    const sep = row.indexOf('\t'),
      file = row.slice(sep + 1)
    const [mode, , sha, size] = row.slice(0, sep).trim().split(/\s+/)
    if (!usable(file) || !mode.startsWith('100')) return []
    if (+size > sizeLimit) {
      skip.push(file)
      return []
    }
    return [{ file, sha }]
  })
  if (paths.length) {
    const output = run(['cat-file', '--batch'], paths.map((p) => p.sha + '\n').join(''))
    let offset = 0
    for (const { file, sha } of paths) {
      const sep = output.indexOf(10, offset)
      const [hash, kind, len] = output.toString('utf8', offset, sep).split(' ')
      if (hash !== sha || kind !== 'blob') throw Error('Unexpected object for ' + file)
      before[file] = output.toString('utf8', sep + 1, sep + 1 + Number(len))
      offset = sep + 2 + Number(len)
    }
  }
  const after: Files = Object.assign(Object.create(null), before)
  for (const file of changed.filter(usable)) {
    delete after[file]
    const path = join(root, file)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) continue
    if (!stat.isFile() || stat.size > sizeLimit) {
      skip.push(file)
      continue
    }
    after[file] = readFileSync(path, 'utf8')
  }
  let repo = basename(root)
  try {
    const origin = read('remote', 'get-url', 'origin')
    const match = origin.match(/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/)
    if (match) repo = match[1]
  } catch {}
  return {
    before,
    after,
    files: changed,
    base,
    head: head + (dirty ? ' + working tree' : ''),
    repo,
    ref,
    title: dirty
      ? 'Local changes against ' + ref
      : head === base
        ? 'No changes'
        : read('log', '-1', '--format=%s', head),
    skip,
    behind: behind(cwd, base),
  }
}
