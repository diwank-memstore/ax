import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { snapshot } from './git.ts'
import { replay } from './replay.ts'
import type { Report } from './model.ts'

// An answer records the outcome a person wants, never approval of a diff.
// Reverse the two revisions and it still says which side is right.
export type Answer = {
  rule: string
  by: string
  source: string // where they said it, such as a MemStore episode or a PR
  on: string
  cases: { id: string; args: unknown[]; want: string | null }[] // null leaves it open on purpose
}
export type Checked = { answer: Answer; id: string; args: unknown[]; got: string }
export type Settled = {
  kept: Checked[]
  broken: Checked[]
  unchecked: Checked[]
  edited: Answer[]
  questions: Question[]
  blind: number // exports with no comparable call, so no question could form
}
export type Question = {
  changed: string
  exports: string[]
  example: { call: string; before: string; after: string }
  related: string[] // rules already decided for these exports
  recall: { query: string; context: string }
}

export const file = 'ax.answers.jsonl'
const parse = (text: string): Answer[] =>
  text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
const key = (id: string, args: unknown[]) => id + JSON.stringify(args)
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

export function load(cwd: string, base: string) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trimEnd()
  const now = existsSync(join(root, file)) ? parse(readFileSync(join(root, file), 'utf8')) : []
  // Ask whether the base has the file, so a corrupt one is an error and not an absence.
  const recorded = git(root, 'ls-tree', '--name-only', base, '--', file).trim()
  const old = recorded ? parse(git(root, 'show', base + ':' + file)) : []
  const kept = new Set(now.map((a) => JSON.stringify(a)))
  return { root, now, edited: old.filter((a) => !kept.has(JSON.stringify(a))) }
}

export function settle(cwd: string, d: Report): Settled {
  const { now, edited } = load(cwd, d.base)
  const out: Settled = { kept: [], broken: [], unchecked: [], edited, questions: [], blind: d.summary.unknown }
  const { after } = now.length ? snapshot(cwd, d.ref) : { after: {} }
  const decided = new Set<string>()
  for (const t of d.targets)
    for (const answer of now) {
      const cases = answer.cases.filter((c) => c.id === t.id)
      if (!cases.length) continue
      // Run every decided case. Mining may no longer find the original input.
      const seen =
        t.status === 'removed'
          ? cases.map(() => ({ ok: true, text: 'the export was removed' }))
          : replay(after, t.file, t.name, cases.map((c) => c.args))
      for (const [i, c] of cases.entries()) {
        decided.add(key(c.id, c.args))
        const row = { answer, id: c.id, args: c.args, got: seen[i].text }
        const fits = seen[i].text === c.want || (c.want === null && t.status !== 'removed')
        ;(!seen[i].ok ? out.unchecked : fits ? out.kept : out.broken).push(row)
      }
    }
  // Exports reached from the same changed declaration share one question.
  const groups = new Map<string, Question>()
  for (const t of d.targets) {
    const hit = t.samples.find((s) => s.result === 'different' && !decided.has(key(t.id, s.args)))
    if (!hit) continue
    const changed = t.path[t.path.length - 1]
    const call = t.name + '(' + hit.args.map((a) => JSON.stringify(a)).join(', ') + ')'
    const related = now.filter((a) => a.cases.some((c) => c.id === t.id)).map((a) => a.rule)
    const q = groups.get(changed)
    if (q) {
      q.exports.push(t.id)
      q.related = [...new Set([...q.related, ...related])]
      continue
    }
    groups.set(changed, {
      changed,
      exports: [t.id],
      example: { call, before: hit.before, after: hit.after },
      related,
      recall: {
        query: `Has anyone decided what ${call} should do in ${d.repo}, or the rule behind it?`,
        context: `It gave ${hit.before} and now gives ${hit.after}. Looking for a decision a person made, with its source. A suggestion from an agent does not count.`,
      },
    })
  }
  out.questions = [...groups.values()]
  return out
}

export function decide(
  d: Report,
  o: { rule: string; keep: string; by?: string; source?: string; only?: string[] },
): Answer {
  if (!o.by || !o.source) throw Error('An answer needs --by and --source. Record who decided and where.')
  if (!['before', 'after', 'either'].includes(o.keep)) throw Error('Keep before, after or either.')
  const cases = d.targets
    .filter((t) => !o.only?.length || o.only.includes(t.name) || o.only.includes(t.id))
    .flatMap((t) => t.samples.filter((s) => s.result === 'different').map((s) => ({ t, s })))
    .map(({ t, s }) => ({
      id: t.id,
      args: s.args,
      want: o.keep === 'either' ? null : o.keep === 'after' ? s.after : s.before,
    }))
  if (!cases.length) throw Error('That report has no differing call to decide.')
  return { rule: o.rule, by: o.by, source: o.source, on: new Date().toISOString().slice(0, 10), cases }
}
export function save(cwd: string, a: Answer) {
  appendFileSync(join(git(cwd, 'rev-parse', '--show-toplevel').trimEnd(), file), JSON.stringify(a) + '\n')
}

export function describe(s: Settled) {
  const call = (c: Checked) => c.id.split('#')[1] + '(' + c.args.map((a) => JSON.stringify(a)).join(', ') + ')'
  const lines: string[] = []
  for (const answer of new Set(s.broken.map((c) => c.answer))) {
    lines.push('BREAKS A DECISION  ' + answer.rule, '  ' + answer.by + ', ' + answer.on + ', ' + answer.source)
    for (const c of s.broken.filter((c) => c.answer === answer).slice(0, 3)) {
      const want = answer.cases.find((x) => key(x.id, x.args) === key(c.id, c.args))!.want
      lines.push('  ' + call(c) + '  wanted ' + want + ', got ' + c.got)
    }
  }
  for (const a of s.edited)
    lines.push('EDITS A DECISION  ' + a.rule, '  ' + a.by + ' decided this. The change under review alters or removes it.')
  if (s.unchecked.length) lines.push(s.unchecked.length + ' decided calls could not run. ' + s.unchecked[0].got)
  if (s.kept.length) lines.push(s.kept.length + ' decided calls still hold.')
  for (const q of s.questions) {
    lines.push('ASK  ' + q.example.call + '  ' + q.example.before + ' → ' + q.example.after)
    if (q.exports.length > 1) lines.push('  One change reaches ' + q.exports.length + ' exports.')
    for (const r of q.related) lines.push('  Already decided for the same export: ' + r)
    lines.push('  recall: ' + q.recall.query)
  }
  if (s.blind) lines.push('NO EVIDENCE for ' + s.blind + ' exports. A question there would go unasked.')
  return lines.join('\n') || 'Nothing to decide.'
}
