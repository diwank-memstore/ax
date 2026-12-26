import { comparable, production } from './paths.ts'
import { describeBehind } from './behind.ts'
import { posix } from 'node:path'
import { snapshot, type Files } from './git.ts'
import { affected } from './index.ts'
import { mine } from './inputs.ts'
import { progress } from './progress.ts'
import { replay } from './replay.ts'
import type { Report, Sample, Target, Hole } from './model.ts'

type Candidate = ReturnType<typeof affected>['targets'][number]
type Seed = ReturnType<typeof mine>[string][number]
type Observed = ReturnType<typeof replay>
import {
  receiverMatches,
  plan,
  classify,
  statusOf,
  holesFor,
  nothingCompared,
  summarize,
} from './rules.ts'

export function bindsTo(seed: Seed, file: string, ambiguous: boolean) {
  // An explicit namespace qualifier always identifies a particular module.
  // For unqualified names, keep local examples and reject ambiguous imports.
  if (!seed.namespace) {
    if (seed.file === file) return true
    if (!ambiguous) return true
  }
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

// Name one call that could not be compared, and the reason. If only one version
// had trouble, that may be the change itself, such as a loop that never ends.
function whyNot(name: string, args: unknown[][], left: Observed, right: Observed) {
  const failed = args.map((_, i) => i).filter((i) => !left[i].ok || !right[i].ok)
  if (!failed.length) return ''
  const i = failed.find((i) => left[i].ok !== right[i].ok) ?? failed[0]
  const call = name + '(' + args[i].map((a) => JSON.stringify(a)).join(', ').slice(0, 80) + ')'
  const side = left[i].ok ? 'Only in your checkout. ' : right[i].ok ? 'Only in the old version. ' : ''
  return side + (left[i].ok ? right : left)[i].text.replace(/^The call\b/, () => call)
}

export function analyze(
  cwd: string,
  ref: string,
  mode: 'full' | 'blind' | 'literal' = 'full',
): Report {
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
    'Also up to 24 inputs per export from numbers in the old version of the changed code, and 24 from numbers only the new version has or numbers tried in new calls.',
    'Inferred seeds are heuristic. A sampled difference needs review. Matching samples do not prove equivalence.',
    'This shows what changed. It cannot say which answer is right.',
  ]
  if (skip.length)
    notes.push('Skipped non-regular or large input files — ' + skip.slice(0, 6).join(', '))
  const newer = new Set(meta.behind?.files)
  notes.push(...describeBehind(ref, meta.behind, [...newer].filter(comparable)))
  const targets: Target[] = []
  const holes: Hole[] = changes.unresolved.map((id) => ({
    kind: 'knowledge',
    id,
    message: id.includes('#')
      ? 'Changed declaration has no supported replay target. Review its public effects.'
      : 'A changed source file has no matched top-level declaration change.',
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
  const labels = [
    ...new Set(selected.flatMap((t) => [t.entry.name, ...t.entry.aliases.map((a) => a.property)])),
  ]
  const a = labels.length ? mine(before, labels) : {}
  const b = labels.length && mode === 'full' ? mine(after, labels) : {}
  for (const [n, item] of selected.entries()) {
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
        item.numbers,
      )
      // The reverse pass visits the last input first, and a large number can stop the
      // worker. Isolate each source's module state and worker budget so new inputs
      // cannot spoil earlier ones.
      const stage = (s: (typeof inputs)[number]) => s.origin + (s.kind === 'number' ? ' number' : '')
      for (const from of new Set(inputs.map(stage))) {
        progress('Comparing calls · function ' + (n + 1) + ' of ' + selected.length + ' · ' + id)
        const batch = inputs.filter((s) => stage(s) === from)
        const args = batch.map((s) => s.args)
        const left = replay(before, file, name, args)
        const right = replay(after, file, name, args)
        for (const [i, sample] of batch.entries()) {
          target.samples.push({
            ...sample,
            before: left[i].text,
            after: right[i].text,
            result: classify(left[i], right[i]),
          })
        }
        target.note ||= whyNot(name, args, left, right)
      }
      target.status = statusOf(target.samples)
      if (!inputs.length)
        target.note = 'Found no call with plain values to run'
    } else target.note = 'Only one version exports this function'
    targets.push(target)
    holes.push(...holesFor(target))
    const theirs = item.changed.filter((f) => newer.has(f))
    if (theirs.length) target.newer = theirs
  }
  progress()
  const summary = summarize(targets)
  const gap = nothingCompared(files, summary, ref)
  if (gap) notes.push(gap)
  return { ...meta, files, source, targets, holes, notes, summary }
}
