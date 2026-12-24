import type { Report, Sample, Target, Hole } from './model.ts'
import { comparable } from './paths.ts'
import { some } from './behind.ts'
import type { mine } from './inputs.ts'
type Seed = ReturnType<typeof mine>[string][number]
type Attempt = Omit<Sample, 'before' | 'after' | 'result'>

export function classify(
  before: { ok: boolean; text: string },
  after: { ok: boolean; text: string },
): Sample['result'] {
  if (!before.ok || !after.ok) return 'inconclusive'
  return before.text === after.text ? 'same' : 'different'
}

export function statusOf(samples: Sample[]): Target['status'] {
  if (samples.some((s) => s.result === 'different')) return 'changed'
  if (samples.some((s) => s.result === 'same')) return 'no difference found'
  return 'unknown'
}

export function summarize(targets: Target[]): Report['summary'] {
  const rows = targets.flatMap((t) => t.samples)
  return {
    sampled: targets.filter((t) => t.samples.some((s) => s.result !== 'inconclusive')).length,
    changed: targets.filter((t) => t.status === 'changed').length,
    unknown: targets.filter((t) => t.status === 'unknown').length,
    attempts: rows.length,
    differences: rows.filter((r) => r.result === 'different').length,
    inconclusive: rows.filter((r) => r.result === 'inconclusive').length,
    baseline: rows.filter((r) => r.origin === 'baseline').length,
    candidate: rows.filter((r) => r.origin === 'candidate').length,
    generated: rows.filter((r) => r.origin === 'generated').length,
  }
}

// Mutate one argument at a time. The vocabulary is shared by every target.
// Generated inputs are exploratory and can fall outside a supported domain.
export function variations(args: unknown[]): unknown[][] {
  const out: unknown[][] = []
  for (const [i, value] of args.entries()) {
    let edits: unknown[] = []
    if (typeof value === 'string') {
      edits = [
        value.trim(),
        ' ' + value,
        value + ' ',
        value.normalize('NFD'),
        value + '\u0301',
        value + value,
        value.slice(1),
        value.toUpperCase(),
      ]
    } else if (typeof value === 'number') {
      const str = String(value)
      edits = [value - 1, value + 1, -value, str, ' ' + str, str + ' ']
    } else if (typeof value === 'boolean') edits = [!value]
    else if (Array.isArray(value))
      edits = [[], value.slice(1), [...value].reverse(), value.concat(value)]
    for (const edit of edits)
      if (!Object.is(edit, value)) {
        const next = args.slice()
        next[i] = edit
        out.push(next)
      }
  }
  return out
}

export function receiverMatches(owner: string, receiver: string, header: string) {
  if (owner === receiver) return true
  const renames = header.matchAll(/([\w$]+)\s+as\s+([\w$]+)/g)
  return [...renames].some((m) => m[1] === owner && m[2] === receiver)
}

export function plan(
  old: Seed[],
  fresh: Seed[],
  mode: 'full' | 'blind' | 'literal' = 'full',
): Attempt[] {
  const group = (seed: Seed, origin: Attempt['origin'], args = seed.args): Attempt => ({
    args,
    origin,
    kind: origin === 'generated' ? 'variation' : seed.kind,
    file: seed.file,
    line: seed.line,
  })
  const tried = new Set<string>()
  function unique(all: Attempt[], cap: number) {
    const keep: Attempt[] = []
    for (const row of all) {
      const key = JSON.stringify(row.args)
      if (tried.has(key) || key.length > 1400) continue
      tried.add(key)
      keep.push(row)
      if (keep.length >= cap) break
    }
    return keep
  }
  const fixed = unique(
    old.map((s) => group(s, 'baseline')),
    36,
  )
  // The candidate can never supply or displace a seed for the earlier stages.
  const rounds = fixed.map((s) => variations(s.args))
  const mutations: Attempt[] = []
  for (let i = 0; i < Math.max(0, ...rounds.map((r) => r.length)); i++) {
    for (const [j, r] of rounds.entries())
      if (i < r.length)
        mutations.push({ ...fixed[j], kind: 'variation', args: r[i], origin: 'generated' })
  }
  const generated = mode === 'literal' ? [] : unique(mutations, 72)
  const added =
    mode === 'full'
      ? unique(
          fresh.map((s) => group(s, 'candidate')),
          28,
        )
      : []
  return [...fixed, ...generated, ...added]
}

// A run that compared no call says nothing about the files that changed.
export function nothingCompared(files: string[], s: Report['summary'], ref: string) {
  const open = files.filter(comparable)
  if (!open.length || s.attempts > s.inconclusive) return ''
  return (
    'Nothing was compared, so this is not a pass. ax diff found no call it could compare in ' +
    some(open) +
    '. Run your tests with ax test ' +
    ref +
    ', or write a probe for ax try ' +
    ref +
    '.'
  )
}

export function holesFor(t: Target): Hole[] {
  const holes: Hole[] = []
  const add = (kind: Hole['kind'], message: string) => holes.push({ kind, id: t.id, message })
  const hit = t.samples.find((s) => s.result === 'different')
  if (hit)
    add(
      'decision',
      'Confirm whether this observable difference is intended. ' +
        t.name +
        '(' +
        hit.args.map((a) => JSON.stringify(a)).join(', ') +
        ')',
    )
  if (t.status === 'unknown') add(t.samples.length ? 'knowledge' : 'verification', t.note)
  if (t.status === 'added' || t.status === 'removed')
    add('decision', 'Review the ' + t.status + ' export. A two-sided replay is unavailable.')
  if (t.status !== 'unknown' && t.samples.some((s) => s.result === 'inconclusive'))
    add('knowledge', 'At least one observation could not be compared. ' + t.note)
  return holes
}
