import { production } from './paths.ts'
import { posix } from 'node:path'
import { snapshot, type Files } from './git.ts'
import { affected } from './index.ts'
import { mine } from './inputs.ts'
import { replay } from './replay.ts'
import type { Report, Sample, Target, Hole } from './model.ts'

type Candidate = ReturnType<typeof affected>['targets'][number]
type Seed = ReturnType<typeof mine>[string][number]
import { receiverMatches, plan, classify, statusOf, holesFor, summarize } from './rules.ts'

export function bindsTo(seed: Seed, file: string, ambiguous: boolean) {
  // A JSDoc call in the source is local. For names with multiple exported
  // definitions, require a relative import resolving to the declaring module.
  if (seed.file === file) return true
  if (!ambiguous) return true
  if (!seed.imported?.startsWith('.')) return false
  const dest = posix.join(posix.dirname(seed.file), seed.imported).replace(/\.[mc]?[jt]sx?$/, '')
  const stem = file.replace(/\.[mc]?tsx?$/, '')
  return stem === dest || stem === dest + '/index'
}

function localSeeds(
  t: Candidate,
  mined: ReturnType<typeof mine>,
  files: Files,
  ambiguous: boolean,
): Seed[] {
  const { file, name, aliases, min } = t.entry
  const out: Seed[] = []
  for (const seed of mined[name] || []) {
    if (seed.receiver) continue
    if (!bindsTo(seed, file, ambiguous)) continue
    out.push(seed)
  }
  for (const alias of aliases)
    for (const seed of mined[alias.property] || []) {
      if (!seed.receiver || !bindsTo(seed, file, ambiguous)) continue
      // A default namespace or a named import of a property table.
      const header = files[seed.file]?.slice(0, 8000) || ''
      if (receiverMatches(alias.owner, seed.receiver, header)) out.push(seed)
    }
  const rank = (s: Seed) => (s.kind === 'test' ? 0 : s.kind === 'example' ? 1 : 2)
  return out
    .filter((s) => s.args.length >= min && JSON.stringify(s.args).length < 1000)
    .sort((a, b) => rank(a) - rank(b) || a.file.localeCompare(b.file) || a.line - b.line)
}

export function analyze(cwd: string, ref: string, mode: 'full' | 'blind' | 'literal' = 'full'): Report {
  const { before, after, files, skip, ...meta } = snapshot(cwd, ref)
  const source = files.filter(production)
  const changes = source.length
    ? affected(before, after, source)
    : { seeds: [], unresolved: [], targets: [], ambiguous: new Set<string>() }
  const notes = [
    'Compared ' +
      ref +
      ' directly to the checkout. Named TypeScript functions and arrows are candidates for behavior review.',
    'Up to three static reference edges. Dynamic dispatch, re-export-only changes, wrappers and package export restrictions may be missed.',
    'Input mode ' +
      mode +
      '. Up to 36 original calls, 72 generic variations and 28 new calls per export. Earlier sources win exact duplicates.',
    'Inferred seeds are heuristic. A sampled difference needs review. Matching samples do not prove equivalence.',
    'No approved behavior panel. Adherence is unscored.',
  ]
  if (skip.length)
    notes.push('Skipped non-regular or large input files — ' + skip.slice(0, 6).join(', '))
  const targets: Target[] = []
  const holes: Hole[] = changes.unresolved.map((id) => ({
    kind: 'knowledge',
    id,
    message: 'A changed source file has no matched top-level declaration change.',
  }))
  const selected = changes.targets.slice(0, 24)
  if (changes.targets.length > selected.length)
    holes.push({
      kind: 'knowledge',
      id: 'budget',
      message:
        'Skipped ' +
        (changes.targets.length - selected.length) +
        ' more candidate exports at the traversal cap.',
    })
  if (!changes.targets.length && changes.seeds.length)
    holes.push({
      kind: 'knowledge',
      id: 'reachability',
      message:
        'No supported outward-facing callable was found for ' + changes.seeds.slice(0, 4).join(', '),
    })
  const labels = [
    ...new Set(selected.flatMap((t) => [t.entry.name, ...t.entry.aliases.map((a) => a.property)])),
  ]
  const a = labels.length ? mine(before, labels) : {}
  const b = labels.length && mode === 'full' ? mine(after, labels) : {}
  for (const item of selected) {
    const { id, file, name, line } = item.entry
    const target: Target = {
      id,
      file,
      name,
      line,
      path: item.path,
      status: item.both ? 'unknown' : item.added ? 'added' : 'removed',
      samples: [],
      note: '',
    }
    if (item.both) {
      const ambiguous = changes.ambiguous.has(name)
      const inputs = plan(
        localSeeds(item, a, before, ambiguous),
        localSeeds(item, b, after, ambiguous),
        mode,
      )
      const args = inputs.map((s) => s.args)
      const left = replay(before, file, name, args),
        right = replay(after, file, name, args)
      target.samples = inputs.map((s, i) => ({
        ...s,
        before: left[i].text,
        after: right[i].text,
        result: classify(left[i], right[i]),
      }))
      target.status = statusOf(target.samples)
      const bad = left.concat(right).find((v) => !v.ok)
      if (!inputs.length)
        target.note =
          'No supported literal calls with enough arguments. Supply a fixture or a domain adapter.'
      else if (bad) target.note = bad.text
    } else target.note = 'Only one side exports this callable.'
    targets.push(target)
    holes.push(...holesFor(target))
  }
  return { ...meta, files, source, targets, holes, notes, summary: summarize(targets) }
}
