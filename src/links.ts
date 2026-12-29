import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { join, posix, relative } from 'node:path'

const spellings = (path: string) => {
  const stem = path.replace(/\.([cm]?)jsx?$/, '.$1ts')
  return [path, stem, stem + 'x', ...['.ts', '.tsx', '.js', '/index.ts', '/index.js'].map((e) => path + e)]
}

// Any quoted path that names a repository file counts as a link. That covers
// imports, require, new URL and join(import.meta.dirname, 'worker.cjs').
export function links(source: string, file: string, exists: (path: string) => boolean) {
  const found = new Set<string>()
  for (const [, , text] of source.matchAll(/(['"`])((?:\.{1,2}\/)?[\w@./-]{1,200})\1/g)) {
    if (!text.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(text)) continue
    const path = spellings(posix.normalize(posix.join(posix.dirname(file), text))).find(exists)
    if (path) found.add(path)
  }
  return found
}

// The quoted text in a file, and the words in it, since a test can run a shell
// command. Start at every quote, so that an apostrophe in a comment hides nothing.
function words(source: string) {
  const found = new Set<string>()
  for (const [, , line, block] of source.matchAll(/(?=(['"])((?:(?!\1).){1,300})\1)|(?=`([^`]{1,4000})`)/g)) {
    const text = line ?? block
    for (const word of [text, ...text.split(/[\s'"`;=&|()<>,{}$]+/)])
      if (/[./]/.test(word)) found.add(word.replace(/[?#].*$/, ''))
  }
  return found
}

const sizeLimit = 1_500_000
// Look at one copy after its tests ran. They may have changed or locked a file,
// and a link can lead outside, so a file that can't be read here tells us nothing.
function look(tree: string, file: string) {
  try {
    const path = realpathSync(join(tree, file))
    const real = relative(tree, path)
    const stat = lstatSync(path)
    if (real.startsWith('..') || !stat.isFile()) return
    // Follow programs only. A document can describe files that nothing ran.
    const program = /\.[cm]?[jt]sx?$/i.test(real) || !posix.extname(real)
    return { real, text: program && stat.size <= sizeLimit ? readFileSync(path, 'utf8') : '' }
  } catch {}
}

// List the files that the tests in one copy don't seem to have used. Follow the
// paths written in what they loaded, because a test can start a program or read
// a file without importing it. This can miss a use, so treat it as a hint.
export function untouched(tree: string, open: string[], loaded: Iterable<string>, files: Set<string>) {
  const named = new Map<string, string[]>()
  for (const file of files) {
    const name = posix.basename(file)
    if (!named.has(name)) named.set(name, [])
    named.get(name)!.push(file)
  }
  const exists = (path: string) => {
    if (!files.has(path)) return false
    try {
      return !!lstatSync(join(tree, path))
    } catch {
      return false
    }
  }
  const seen = new Set<string>()
  for (const path of loaded) {
    // A module loaded through a linked folder also uses the link.
    let at = path
    while (!files.has(at) && at !== posix.dirname(at)) at = posix.dirname(at)
    seen.add(at)
  }
  const ran = new Set(seen)
  for (const file of seen) {
    const found = look(tree, file)
    if (!found) continue
    seen.add(found.real)
    // An import() in a file that ran would be in the log. If it isn't, it never happened.
    const text = ran.has(file) ? found.text.replace(/\b(?:import|require)\s*\(\s*(['"`])[^'"`\n]*\1/g, '') : found.text
    for (const word of words(text)) {
      // Tests run from the root, so a path can start there or beside the file.
      const from = [posix.dirname(file), ...(word.startsWith('.') ? [] : [''])]
      const exact = from.flatMap((dir) => spellings(posix.normalize(posix.join(dir, word)))).find(exists)
      if (exact) seen.add(exact)
      else {
        // The start of the path may be somewhere else, as in join(root, 'src', 'job.mjs').
        const end = word.replace(/^(?:\.{0,2}\/)+/, '')
        for (const f of named.get(posix.basename(end)) ?? []) if (('/' + f).endsWith('/' + end)) seen.add(f)
      }
    }
  }
  return open.filter((f) => !seen.has(f))
}
