import { posix } from 'node:path'
import { affected } from './index.ts'
import type { Files, snapshot } from './git.ts'
import { testEntry } from './compare-tests.ts'
import { production, usable } from './paths.ts'

type Tree = ReturnType<typeof snapshot>
type Location = { file: string; line: number; offset: number; kind: 'source' | 'test'; changed: boolean }
export type Match = Location & { relevance: number }

// Code excerpts are opt-in, including untracked files. Keep the menu separate
// from the snippets so most candidates need only a path and a few names.
export function sensitive(file: string) {
  return (
    /(^|\/)\.|(?:^|[./_-])(?:secret[s]?|credentials?|env|private[-_]?key|id_(?:rsa|dsa|ecdsa|ed25519))(?:[./_-]|$)/i.test(
      file,
    ) ||
    /\.(?:pem|key|p12|p8|pfx|ppk|jks|keystore|kdbx|tfvars|tfstate)$/i.test(file) ||
    // Source files often have these names too, and a reviewer needs to see those.
    /(?:^|[./_-])(?:tokens?|passwords?|service[-_]?account[^/]*)\.(?:json|ya?ml|toml|ini|txt|csv)$/i.test(file)
  )
}
// A key can sit in a file with an ordinary name. Look for formats that mean
// little else. This can't recognize a password or a private value in code.
export function secret(text: string) {
  return /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY|\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|\bgh[opsur]_[A-Za-z0-9]{36}|\bgithub_pat_\w{20}|\bxox[abeprs]-[\w-]{10}|\bsk-(?:proj|ant|svcacct)-[\w-]{20}|\b[rs]k_live_\w{20}|\bAIza[\w-]{35}/.test(
    text,
  )
}
export function eligible(file: string) {
  return usable(file) && /\.[cm]?[jt]sx?$/i.test(file) && file.length <= 240 && !sensitive(file)
}
function firstChange(b: string, a: string) {
  let i = 0
  while (i < b.length && b[i] === a[i]) i++
  return i
}

export function navigation(tree: Tree) {
  const { before, after, files, skip } = tree
  const changed = new Set(files)
  const omitted = new Set(skip)
  const sources = files.filter((f) => eligible(f) && !omitted.has(f) && !testEntry(f))
  const ts = sources.filter(production)
  const targets = ts.length ? affected(before, after, ts).targets : []
  const trails = targets
    .filter((t) => t.path.every((p) => eligible(p.split('#')[0])))
    .slice(0, 12)
    .map((t) => t.path.map((p) => p.slice(0, 280)))
  const names = targets.slice(0, 24).map((t) => t.entry.name)
  const tests = Object.keys(after).filter((f) => eligible(f) && testEntry(f) && !omitted.has(f))
  const weight = (f: string) => (changed.has(f) ? 2 : names.some((n) => after[f].includes(n)) ? 1 : 0)
  const priority = new Map(tests.map((f) => [f, weight(f)]))
  tests.sort((a, b) => priority.get(b)! - priority.get(a)! || a.localeCompare(b))
  const candidates = [...sources.slice(0, 16), ...tests.slice(0, 16)]
  const menu = candidates.map((file, i) => {
    const old = before[file] ?? '',
      current = after[file] ?? ''
    const kind = testEntry(file) ? ('test' as const) : ('source' as const)
    const reference = names.find((n) => current.includes(n))
    const offset = changed.has(file) ? firstChange(old, current) : reference ? current.indexOf(reference) : 0
    const line = (current || old).slice(0, offset).split('\n').length
    const text = (current || old).slice(0, 30_000)
    const pattern =
      kind === 'test'
        ? /\b(?:test|it|describe)\s*\(\s*['"]([^'"\n]{1,96})['"]/g
        : /\b(?:function|class|const|enum|interface|type)\s+([\w$]{1,72})/g
    const labels = Array.from(text.matchAll(pattern), (m) => m[1]).slice(0, 6)
    return { id: 'item_' + i, file, line, offset, kind, changed: changed.has(file), labels }
  })
  const included = new Set([...sources, ...tests])
  return {
    menu,
    trails,
    counts: {
      sources: sources.length,
      tests: tests.length,
      skippedChanges: files.filter((f) => !included.has(f)).length,
      targets: targets.length,
    },
  }
}

// Any quoted path that names a repository file counts as a link. That covers
// imports, require, new URL and join(import.meta.dirname, 'worker.cjs').
function links(files: Files, file: string) {
  const found = new Set<string>()
  for (const [, , text] of files[file].matchAll(/(['"`])((?:\.{1,2}\/)?[\w@./-]{1,200})\1/g)) {
    if (!text.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(text)) continue
    const path = posix.normalize(posix.join(posix.dirname(file), text))
    const stem = path.replace(/\.([cm]?)jsx?$/, '.$1ts')
    for (const p of [
      path,
      stem,
      stem + 'x',
      ...['.ts', '.tsx', '.js', '/index.ts', '/index.js'].map((e) => path + e),
    ])
      if (Object.hasOwn(files, p)) {
        found.add(p)
        break
      }
  }
  return found
}

// The tests closest to each changed file must run. A ranking can add to them
// and never leave one out. Search each revision by its own imports, so a test
// or link added by the candidate cannot shorten the baseline's search.
export function nearestTests({ before, after }: Pick<Tree, 'before' | 'after'>, changed: string[]) {
  const why = new Map<string, string>()
  const missed = new Set<string>()
  const reached = new Set<string>()
  for (const files of [before, after]) {
    const users = new Map<string, Set<string>>()
    for (const file of Object.keys(files))
      for (const used of links(files, file)) {
        if (!users.has(used)) users.set(used, new Set())
        users.get(used)!.add(file)
      }
    for (const source of changed) {
      if (!Object.hasOwn(files, source)) continue
      const seen = new Set([source])
      let ring = [source]
      let tests: string[] = []
      while (ring.length && !tests.length) {
        ring = [...new Set(ring.flatMap((f) => [...(users.get(f) ?? [])]))].filter((f) => !seen.has(f))
        for (const f of ring) seen.add(f)
        tests = ring.filter((f) => testEntry(f) && Object.hasOwn(after, f))
      }
      ;(tests.length ? reached : missed).add(source)
      for (const t of tests) if (!why.has(t)) why.set(t, source)
    }
  }
  // Missed in one revision, or in every revision that has the file.
  return { why, missed: [...missed], unreached: [...missed].filter((f) => !reached.has(f)) }
}

// Center long single-line edits as well as multiline changes.
export function excerpt({ before, after }: Tree, match: Match) {
  const { file, line } = match
  const old = before[file] ?? '',
    current = after[file] ?? ''
  const start = Math.max(0, match.offset - 180)
  const clip = (s: string) => s.slice(start, start + 800)
  return { file, line, kind: match.kind, before: match.changed ? clip(old) : undefined, after: clip(current) }
}
