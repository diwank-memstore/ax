import { affected } from './index.ts'
import type { snapshot } from './git.ts'
import { testEntry } from './compare-tests.ts'
import { production, usable } from './paths.ts'

type Tree = ReturnType<typeof snapshot>
type Location = { file: string; line: number; offset: number; kind: 'source' | 'test'; changed: boolean }
export type Match = Location & { relevance: number }

// Code excerpts are opt-in, including untracked files. Keep the menu separate
// from the snippets so most candidates need only a path and a few names.
export function eligible(file: string) {
  return (
    usable(file) &&
    /\.[cm]?[jt]sx?$/i.test(file) &&
    file.length <= 240 &&
    !/(^|\/)\.|(?:^|[./_-])(?:secret[s]?|credentials?|env|private[-_]?key)(?:[./_-]|$)/i.test(file)
  )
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

// Center long single-line edits as well as multiline changes.
export function excerpt({ before, after }: Tree, match: Match) {
  const { file, line } = match
  const old = before[file] ?? '',
    current = after[file] ?? ''
  const start = Math.max(0, match.offset - 180)
  const clip = (s: string) => s.slice(start, start + 800)
  return { file, line, kind: match.kind, before: match.changed ? clip(old) : undefined, after: clip(current) }
}
