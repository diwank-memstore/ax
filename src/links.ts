import { posix } from 'node:path'
import { usable } from './paths.ts'

// Any quoted path that names a repository file counts as a link. That covers
// imports, require, new URL and join(import.meta.dirname, 'worker.cjs').
export function links(source: string, file: string, exists: (path: string) => boolean) {
  const found = new Set<string>()
  for (const [, , text] of source.matchAll(/(['"`])((?:\.{1,2}\/)?[\w@./-]{1,200})\1/g)) {
    if (!text.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(text)) continue
    const path = posix.normalize(posix.join(posix.dirname(file), text))
    const stem = path.replace(/\.([cm]?)jsx?$/, '.$1ts')
    for (const p of [
      path,
      stem,
      stem + 'x',
      ...['.ts', '.tsx', '.js', '/index.ts', '/index.js'].map((e) => path + e),
    ])
      if (exists(p)) {
        found.add(p)
        break
      }
  }
  return found
}

// Follow the paths written in the files that a test run loaded, because a test
// can start a program or read a file without importing it. Tests run from the
// root, so a path can start there too. What's left had no visible part in the
// run. For anything but a module, its name is enough.
export function untouched(
  changed: string[],
  loaded: Iterable<string>,
  files: Set<string>,
  read: (file: string) => string[],
) {
  const seen = new Set(loaded)
  const named = new Set<string>()
  const others = changed.filter((f) => !usable(f))
  for (const file of seen)
    // A script such as bin/jibe often has no extension.
    for (const source of usable(file) || !posix.extname(file) ? read(file) : []) {
      for (const from of [file, ''])
        for (const used of links(source, from, (p) => files.has(p))) seen.add(used)
      for (const f of others) if (source.includes(posix.basename(f))) named.add(f)
    }
  return changed.filter((f) => !seen.has(f) && !named.has(f))
}
