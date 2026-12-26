import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { snapshot, type Files } from './git.ts'
import { graph } from './index.ts'
import { replay } from './replay.ts'
import type { Report, Sample } from './model.ts'
import { testPath } from './paths.ts'
import { entries, append, type Entry } from './mdx.ts'
import { KnownError } from './errors.ts'
import { checkSource } from './preflight.ts'

// A null want accepts any result. Only older records use it. An either records both answers.
type Call = { id: string; args: unknown[]; want: string | null; or?: string; reject?: string }
export type Answer = {
  rule: string
  by: string
  source: string
  on: string
  scope?: string
  why?: string
  // Legacy records name exact calls. A policy check needs separate approval.
  property?: 'proposed' | 'approved'
  checkSha256?: string
  witness?: Call
  // An export whose return value may change, and how far. The extent is 'any' or
  // an exported check that receives (before, after, args) and returns true.
  free?: string
  within?: string
  cases: Call[]
}
export type Free = {
  answer: Answer
  id: string
  added: boolean // absent from the base, so this change grants its own freedom
  differ?: number // differences covered, once the calls have been compared
  example?: Question['example']
}
export type Checked = { answer: Answer; id: string; args: unknown[]; got: string; count?: number }
export type Settled = {
  kept: Checked[]
  broken: Checked[]
  unchecked: Checked[]
  edited: Answer[]
  proposed: Checked[]
  stale: Checked[]
  free: Free[]
  questions: Question[]
  blind: number
  gaps: string[]
}
export type Question = {
  changed: string
  exports: string[]
  open: number // differing calls in this group that remain undecided
  example: { call: string; before: string; after: string; origin: string }
  related: string[] // rules already decided for these exports
  recall: { query: string; context: string }
}

export const file = 'decisions.jsonl'
export const exactScope = 'this call only'
type Options = {
  expr?: string
  property?: string
  witness?: string
  want?: string
  throws?: string
  reject?: string
  status?: string
  scope?: string
  by?: string
  source?: string
  why?: string
  'witness-want'?: string
  free?: string
  within?: string
  keep?: string
}
const present = (s: unknown): s is string => typeof s === 'string' && !!s.trim()
const target = /^(?:(?!\.{1,2}\/)[^/#\\\r\n]+\/)*[^/#\\\r\n]+\.[cm]?[jt]sx?#[a-zA-Z_$][\w$]*$/
function valid(c: Call) {
  return (
    !!c &&
    typeof c.id === 'string' &&
    target.test(c.id) &&
    Array.isArray(c.args) &&
    (c.want === null || present(c.want)) &&
    (c.or === undefined || (c.want !== null && present(c.or)))
  )
}
function extent(a: Answer) {
  if (a.free === undefined) return a.within === undefined
  if (!target.test(a.free) || a.cases.length || a.witness || a.property) return false
  return a.within === 'any' ? !a.checkSha256 : target.test(a.within ?? '')
}
const parse = (text: string, where = file): Answer[] =>
  text.split('\n').flatMap((line, i) => {
    if (!line.trim()) return []
    const wrong = () =>
      new KnownError('Line ' + (i + 1) + ' of ' + where + " isn't a decision that jibe can read.")
    let a: Answer
    try {
      a = JSON.parse(line)
    } catch {
      throw wrong()
    }
    if (
      !a ||
      ![a.rule, a.by, a.source, a.on].every(present) ||
      !Array.isArray(a.cases) ||
      (!a.cases.length && !a.witness && !a.free) ||
      !extent(a) ||
      !a.cases.every(valid) ||
      (a.why !== undefined && !present(a.why)) ||
      (a.scope !== undefined && !present(a.scope)) ||
      (a.witness !== undefined && !valid(a.witness)) ||
      (a.checkSha256 !== undefined &&
        (!(a.property || a.free) || !/^[0-9a-f]{64}$/.test(a.checkSha256))) ||
      (a.property !== undefined &&
        (!['approved', 'proposed'].includes(a.property) ||
          a.cases.length !== 1 ||
          a.cases[0].want !== 'true'))
    )
      throw wrong()
    return a
  })

// Accept only an export path and JSON arguments. Never eval stored text.
function call(expr: string, want: string, reject?: string): Call {
  const start = expr.indexOf('('),
    id = expr.slice(0, start)
  if (start < 1 || !expr.endsWith(')') || !target.test(id))
    throw new KnownError(
      "Can't read the call '" +
        expr +
        "'. Write it as FILE#FUNCTION(ARGUMENTS), such as cart.ts#fee(4), with the path from the top of the repository.",
    )
  const raw = expr.slice(start + 1, -1)
  let args: unknown[]
  try {
    args = JSON.parse('[' + raw + ']', finite)
  } catch (e) {
    if (!(e instanceof SyntaxError)) throw e
    throw new KnownError("Can't read the arguments in " + expr + '. Write them as JSON, such as 4 or "pen".')
  }
  const c = { id, args, want, reject }
  if (reject !== undefined && matches(want, reject))
    throw new KnownError('Wanted and rejected outcomes must differ')
  return c
}
function finite(_key: string, value: unknown) {
  if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0)))
    throw new KnownError('Use finite JSON numbers other than -0')
  return value
}
// Match the worker's lossless display for the supported JSON subset.
function render(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(render).join(', ') + ']'
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .map(([k, v]) => JSON.stringify(k) + ': ' + render(v))
        .join(', ') +
      '}'
    )
  return JSON.stringify(value)
}
function expected(raw: string) {
  try {
    return render(JSON.parse(raw, finite))
  } catch {
    throw new KnownError(
      "Can't read '" + raw + "' as JSON. Write a number as 3, and text with its own quotes, as in '\"pen\"'.",
    )
  }
}
export const accepts = (c: Call, got: string) => matches(c.want, got) || (c.or !== undefined && matches(c.or, got))
// Keep observation text intact for diffs. A JSON decision compares values.
function matches(want: string | null, got: string) {
  if (want === null || want === got) return true
  if (want === 'throws any') return got.startsWith('throws ')
  if (/^throws [A-Za-z_$][\w$]*$/.test(want)) return got.startsWith(want + '(')
  try {
    return isDeepStrictEqual(JSON.parse(want, finite), JSON.parse(got, finite))
  } catch {
    // Includes non-JSON observations such as thrown errors and argument mutations.
    return false
  }
}

export function explicit(rule: string, o: Options): Answer {
  if (!present(rule) || ![o.by, o.source, o.scope].every(present))
    throw new KnownError('Give a rule, --scope, --by and --source.')
  if (o.expr !== undefined && (o.property !== undefined || o.witness !== undefined))
    throw new KnownError('Use --expr for one exact decision or --property with an optional --witness.')
  if (o.status !== undefined && (!o.property || !['approved', 'proposed'].includes(o.status)))
    throw new KnownError('Use --status proposed or approved with --property.')
  if (o['witness-want'] !== undefined && !o.witness) throw new KnownError('--witness-want needs --witness.')
  if (
    o.throws !== undefined &&
    (!o.expr || o.want !== undefined || o.reject !== undefined || !/^[A-Za-z_$][\w$]*$/.test(o.throws))
  )
    throw new KnownError('Use --throws TypeError or --throws any with --expr alone.')
  if (o.expr !== undefined && o.want === undefined && !o.throws)
    throw new KnownError('--expr needs --want JSON or --throws NAME.')
  if (!o.property && !o.expr && (o.want !== undefined || o.reject !== undefined))
    throw new KnownError('Use --witness-want with a standalone witness.')
  if (o.free !== undefined) {
    const others = [o.expr, o.property, o.witness, o.want, o.throws, o.reject, o.status, o['witness-want']]
    if (!target.test(o.free) || [...others, o.keep].some((x) => x !== undefined))
      throw new KnownError('Use --free with one exported function, such as cart.ts#tags, and no calls or outcomes.')
    if (o.within !== 'any' && !target.test(o.within ?? ''))
      throw new KnownError(
        "Say how far it may change. Use --within 'test/check.ts#sameTags', an export that takes the old and new results and returns true if the change is fine, or --within any if nobody minds.",
      )
  } else if (o.within !== undefined) throw new KnownError('--within needs --free.')
  const cases: Call[] = []
  if (o.property || o.expr) {
    const want = o.throws ? 'throws ' + o.throws : expected(o.want ?? 'true')
    if (o.property && want !== 'true') throw new KnownError('A property should return true or {holds, cases}.')
    cases.push(call((o.property ?? o.expr)!, want, o.reject === undefined ? undefined : expected(o.reject)))
  }
  if (!cases.length && !o.witness && !o.free)
    throw new KnownError('Supply --expr, --property, --witness or --free.')
  return {
    rule,
    by: o.by!,
    source: o.source!,
    scope: o.scope!,
    why: o.why,
    on: new Date().toISOString().slice(0, 10),
    property: o.property ? (o.status === 'approved' ? 'approved' : 'proposed') : undefined,
    witness: o.witness ? call(o.witness, expected(o['witness-want'] ?? 'true')) : undefined,
    free: o.free,
    within: o.within,
    cases,
  }
}
export function expression(c: Pick<Call, 'id' | 'args'>) {
  return c.id + '(' + c.args.map((v) => JSON.stringify(v)).join(',') + ')'
}

// Both formats feed the very same validator and replay engine.
export function fromEntry(e: Entry) {
  return { ...explicit(e.rule, { ...e, scope: exactScope }), on: e.on }
}

export function mdxEntry(a: Answer): Entry {
  const [c] = a.cases
  if (a.scope !== exactScope || a.property || a.free || a.witness ||
      a.cases.length !== 1 || c.or !== undefined || c.want === null)
    throw new KnownError('Use --mdx with one --expr and --want. Scope is this call only.')
  const entry = {
    rule: a.rule, by: a.by, source: a.source, on: a.on, why: a.why,
    expr: expression(c), want: c.want, reject: c.reject,
  }
  fromEntry(entry)
  return entry
}
export function saveMdx(cwd: string, a: Answer) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trimEnd()
  return append(root, a.cases[0].id.split('#')[0], mdxEntry(a))
}
const key = (id: string, args: unknown[]) => id + JSON.stringify(args)
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

// A replacement witness can demonstrate the same property. Losing one,
// weakening the property or changing the authority still requires review.
function decisionKey(a: Answer) {
  return JSON.stringify(a.property && a.witness ? { ...a, witness: true } : a)
}
export function load(cwd: string, base: string) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trimEnd()
  const now = existsSync(join(root, file)) ? parse(readFileSync(join(root, file), 'utf8')) : []
  // Ask whether the base has the file, so a corrupt one is an error and not an absence.
  const recorded = git(root, 'ls-tree', '--name-only', base, '--', file).trim()
  const old = recorded ? parse(git(root, 'show', base + ':' + file), file + ' in ' + base.slice(0, 9)) : []
  const mdx = entries(root, base)
  now.push(...mdx.now.map(fromEntry))
  old.push(...mdx.old.map(fromEntry))
  const kept = new Set(now.map(decisionKey))
  return { root, now, old, edited: old.filter((a) => !kept.has(decisionKey(a))) }
}

// Record the checker, leaving the implementation it exercises free to change.
const digest = (source: string) => createHash('sha256').update(source.replace(/\r\n/g, '\n')).digest('hex')

// Pre-hash records can only use a checker from the commit that introduced the
// decision. Never infer approval from the current checkout or a shallow boundary.
function legacyDigest(root: string, base: string, a: Answer, module: string) {
  try {
    if (git(root, 'rev-parse', '--is-shallow-repository').trim() !== 'false') return
    const origin = git(root, 'log', '-1', '--format=%H', '-S' + JSON.stringify(a), base, '--', file).trim()
    if (origin) return digest(git(root, 'show', origin + ':' + module))
  } catch {
    // No usable historical checker. Replay will report the missing evidence.
  }
}

function observe(files: Files, c: Call, property = false) {
  const [module, name] = c.id.split('#')
  const [row] = replay(files, module, name, [c.args], true)
  if (!row.ok || !property) return { ...row, count: undefined }
  // Counts come from the check and do not establish exhaustiveness.
  try {
    const r = JSON.parse(row.text)
    if (typeof r === 'boolean') return { ...row, count: 1 }
    if (typeof r?.holds === 'boolean' && Number.isSafeInteger(r.cases) && r.cases > 0)
      return { ok: true, text: String(r.holds), count: r.cases as number }
  } catch {}
  return {
    ok: false,
    text: 'A property must return a boolean or {holds:boolean,cases:positive integer}',
    count: undefined,
  }
}

// Use the index behind jibe diff. A record can then only name a function that jibe
// would otherwise ask about, and loses its effect when that function goes.
function exported(id: string, source?: string) {
  const entry = source === undefined ? undefined : graph({ [id.split('#')[0]]: source }).entries.get(id)
  return !!entry?.visible && entry.callable
}
// Freedom covers a returned value. Throwing and changing an argument are
// different effects, which a rule about the result does not settle.
const returned = (text: string) => !text.startsWith('throws ') && !text.includes(' · args → ')

export function checkRecords(cwd: string, base: string): Settled {
  return replayRecords(cwd, base).out
}
function replayRecords(cwd: string, base: string) {
  const { root, now, edited, old } = load(cwd, base)
  const out: Settled = {
    kept: [],
    broken: [],
    unchecked: [],
    edited,
    proposed: [],
    stale: [],
    free: [],
    questions: [],
    blind: 0,
    gaps: [],
  }
  const checks = new Map<Answer, Files>()
  if (!now.length && !edited.length) return { out, checks }
  const { before, after } = snapshot(cwd, base)
  // A changed test module must not rewrite both the question and the answer.
  // Preserve the old test helpers for an already committed decision.
  const pinned = { ...after }
  for (const f of Object.keys(before)) if (testPath(f)) pinned[f] = before[f]
  const recorded = new Map(old.map((a) => [decisionKey(a), a]))
  // Find the version of a check that someone approved. Never use an edited one.
  function approved(answer: Answer, module: string, prior: Answer | undefined) {
    const files = prior ? pinned : after
    const hash = answer.checkSha256 ?? (prior && legacyDigest(root, base, prior, module))
    const same = (source?: string) => source !== undefined && digest(source) === hash
    if (same(after[module])) return { files: { ...files, [module]: after[module] } }
    if (same(before[module])) {
      // Also protect checkers outside a conventional test directory.
      out.gaps.push(
        module + '  Decision check edited or removed. Replayed the original against checkout source.',
      )
      return { files: { ...files, [module]: before[module] } }
    }
    return { issue: hash ? 'Checker changed or missing.' : 'No recorded checker version.' }
  }
  // Replay the original exact call even if removed. An edited replacement
  // must not print HOLDS next to the original failure for the same input.
  const originals = edited.filter((a) => !a.property && !a.free && !a.witness)
  const pinnedCalls = new Set(originals.flatMap((a) => a.cases.map((c) => key(c.id, c.args))))
  for (const answer of [...originals, ...now]) {
    const prior = recorded.get(decisionKey(answer))
    if (answer.free) {
      const id = answer.free
      if (!exported(id, after[id.split('#')[0]])) {
        out.gaps.push(id + '  No such exported function. Review the record: ' + answer.rule)
        continue
      }
      out.free.push({ answer, id, added: !prior })
      if (answer.within === 'any') continue
      const module = answer.within!.split('#')[0]
      const { files, issue } = approved(answer, module, prior)
      if (files) checks.set(answer, files)
      else out.gaps.push(module + '  ' + issue + ' It covers no difference. Review the record: ' + answer.rule)
      continue
    }
    let files = prior ? pinned : after
    let holds = true
    if (answer.property) {
      const c = answer.cases[0]
      const module = c.id.split('#')[0]
      const check = approved(answer, module, prior)
      if (!check.files) {
        out.unchecked.push({
          answer,
          id: c.id,
          args: c.args,
          got: module + '  ' + check.issue + ' Review the property and its source.',
        })
        continue
      }
      files = check.files
    } else if (prior) {
      for (const c of answer.cases) {
        const module = c.id.split('#')[0]
        if (testPath(module) && before[module] !== after[module])
          out.gaps.push(
            module + '  Decision check edited or removed. Replayed the original against checkout source.',
          )
      }
    }
    for (const c of answer.cases) {
      if (!prior && !answer.property && pinnedCalls.has(key(c.id, c.args))) continue
      const seen = observe(files, c, !!answer.property)
      const row = { answer, id: c.id, args: c.args, got: seen.text, count: seen.count }
      const ok = seen.ok && accepts(c, seen.text)
      holds &&= ok
      if (!seen.ok) out.unchecked.push(row)
      else if (answer.property === 'proposed') out.proposed.push(row)
      else (ok ? out.kept : out.broken).push(row)
    }
    if (answer.witness && holds) {
      const c = answer.witness
      const seen = observe(after, c)
      const row = { answer, id: c.id, args: c.args, got: seen.text }
      if (!seen.ok) out.unchecked.push(row)
      else if (!matches(c.want, seen.text)) out.stale.push(row)
      else if (!answer.cases.length) out.kept.push(row)
    }
  }
  out.gaps = [...new Set(out.gaps)]
  return { out, checks }
}
// Which returned differences does this freedom allow? A check that cannot
// decide allows none, so the question stays open.
function allowed(f: Free, files: Files | undefined, samples: Sample[], gaps: string[]) {
  const { within, rule } = f.answer
  if (within === 'any') return samples
  if (!files) return []
  const json = samples.flatMap((s) => {
    try {
      return [{ s, args: [JSON.parse(s.before), JSON.parse(s.after), s.args] }]
    } catch {
      return [] // For example undefined or NaN, which a JSON check cannot receive.
    }
  })
  const [module, name] = within!.split('#')
  const rows = replay(files, module, name, json.map((j) => j.args), true)
  const bad = rows.find((r) => !r.ok || !['true', 'false'].includes(r.text))
  if (bad)
    gaps.push(
      within + '  ' + (bad.ok ? 'Expected true or false, got ' : '') + bad.text + ' Review the record: ' + rule,
    )
  return json.filter((_, i) => rows[i].ok && rows[i].text === 'true').map((j) => j.s)
}
export function decisionExit(s: Settled) {
  if (s.broken.length || s.edited.length) return 1
  if (
    s.unchecked.length ||
    s.blind ||
    s.gaps.length ||
    s.stale.length ||
    s.proposed.some((c) => c.got !== 'true')
  )
    return 3
  return 0
}
export function settle(cwd: string, d: Report): Settled {
  const { out, checks } = replayRecords(cwd, d.base)
  for (const f of out.free) f.differ = 0
  const decided = new Set<string>()
  const now = new Set<Answer>()
  for (const c of [...out.kept, ...out.broken, ...out.unchecked, ...out.proposed, ...out.stale]) {
    now.add(c.answer)
    if (
      !c.answer.property &&
      c.answer.cases.length &&
      c.answer.cases.some((k) => key(k.id, k.args) === key(c.id, c.args))
    )
      decided.add(key(c.id, c.args))
  }
  out.blind = d.summary.unknown
  const holes = d.holes
    .filter(
      (h) =>
        h.kind !== 'decision' ||
        d.targets.some((t) => t.id === h.id && ['added', 'removed'].includes(t.status)),
    )
    .map((h) => h.id + '  ' + h.message)
  out.gaps.push(...holes)
  for (const f of d.files)
    if (/\.[cm]?[jt]sx?$/.test(f) && !testPath(f) && !d.source.includes(f))
      out.gaps.push(f + '  jibe diff does not compare this file.')
  // Exports reached from the same changed declaration share one question.
  const groups = new Map<string, Question>()
  for (const t of d.targets) {
    const open = t.samples.filter((s) => s.result === 'different' && !decided.has(key(t.id, s.args)))
    const free = out.free.filter((f) => f.id === t.id)
    const plain = open.filter((s) => returned(s.before) && returned(s.after))
    const covered = new Set<Sample>()
    const show = (s: Sample) => ({
      call: t.name + '(' + s.args.map((a) => JSON.stringify(a)).join(', ') + ')',
      before: s.before,
      after: s.after,
      origin: s.origin,
    })
    for (const f of free) {
      const fits = allowed(f, checks.get(f.answer), plain, out.gaps)
      for (const s of fits) covered.add(s)
      f.differ = fits.length
      if (fits.length) f.example = show(fits[0])
    }
    const remaining = open.filter((s) => !covered.has(s))
    const hit = remaining[0]
    if (!hit) continue
    const changed = t.path[t.path.length - 1]
    const example = show(hit)
    const { call } = example
    const related = [
      ...[...now].filter((a) => a.cases.some((c) => c.id === t.id)).map((a) => a.rule),
      ...free.map(
        (f) => f.answer.rule + (plain.includes(hit) ? ' (this goes further)' : ' (return values only)'),
      ),
    ]
    const q = groups.get(changed)
    if (q) {
      q.open += remaining.length
      q.exports.push(t.id)
      q.related = [...new Set([...q.related, ...related])]
      continue
    }
    groups.set(changed, {
      changed,
      exports: [t.id],
      open: remaining.length,
      example,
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
  o: { rule: string; keep: string; by?: string; source?: string; only?: string[]; all?: boolean },
): Answer {
  if (![o.by, o.source, o.rule].every(present))
    throw new KnownError('An answer needs --by and --source. Record who decided and where.')
  if (!['before', 'after', 'either'].includes(o.keep)) throw new KnownError('Keep before, after or either.')
  const cases = d.targets
    .filter((t) => !o.only?.length || o.only.includes(t.name) || o.only.includes(t.id))
    .flatMap((t) => t.samples.filter((s) => s.result === 'different').map((s) => ({ t, s })))
    .map(({ t, s }) => ({
      id: t.id,
      args: s.args,
      want: o.keep === 'after' ? s.after : s.before,
      or: o.keep === 'either' ? s.after : undefined,
    }))
  if (!cases.length) throw new KnownError('That report has no differing call to decide.')
  if (cases.length > 1 && !o.all)
    throw new KnownError(
      'This would approve ' +
        cases.length +
        ' calls. Select one with --expr and --want, or record an approved property.' +
        (o.keep === 'either' ? ' To free the whole function, use --free ' + cases[0].id + ' --within CHECK.' : ''),
    )
  return { rule: o.rule, by: o.by!, source: o.source!, on: new Date().toISOString().slice(0, 10), cases }
}
export function save(cwd: string, a: Answer) {
  const root = git(cwd, 'rev-parse', '--show-toplevel').trimEnd()
  const path = join(root, file)
  if (a.property || (a.free && a.within !== 'any')) {
    const module = (a.within ?? a.cases[0].id).split('#')[0]
    checkSource(root, module)
    a = { ...a, checkSha256: digest(readFileSync(join(root, module), 'utf8')) }
  }
  if (a.free) {
    const module = join(root, a.free.split('#')[0])
    if (!exported(a.free, existsSync(module) ? readFileSync(module, 'utf8') : undefined))
      throw new KnownError('Cannot find an exported function ' + a.free + '. Use the name that jibe diff shows.')
  }
  const prior = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const line = JSON.stringify(a)
  parse(line)
  if (parse(prior).some((old) => JSON.stringify(old) === line))
    throw new KnownError('This decision is already recorded.')
  appendFileSync(path, (prior && !prior.endsWith('\n') ? '\n' : '') + line + '\n')
  return a
}

export function describe(s: Settled) {
  const lines: string[] = []
  for (const c of s.broken) {
    const a = c.answer
    const { want, or } = a.cases.find((x) => key(x.id, x.args) === key(c.id, c.args))!
    lines.push(
      'BREAKS A DECISION  ' + a.rule,
      '  ' + a.by + ', ' + a.on + ', ' + a.source + ' · ' + (a.scope ?? 'exact call'),
      '  ' +
        expression(c) +
        ' wanted ' +
        want +
        (or === undefined ? '' : ' or ' + or) +
        ', got ' +
        c.got +
        (c.count ? ' · ' + c.count + ' cases' : ''),
    )
  }
  for (const a of s.edited)
    lines.push(
      'EDITS A DECISION  ' + a.rule,
      '  ' + a.by + ' decided this. The change under review alters or removes it.',
    )
  if (s.unchecked.length) {
    lines.push(s.unchecked.length + ' decided calls could not run.')
    for (const c of s.unchecked) lines.push('UNCHECKED  ' + expression(c) + '  ' + c.got)
  }
  for (const c of s.stale)
    lines.push(
      (c.answer.property
        ? 'STALE WITNESS  Replace the example and recheck. '
        : 'OPEN QUESTION  No property was recorded. ') +
        expression(c) +
        ' got ' +
        c.got,
    )
  for (const c of s.proposed)
    lines.push(
      'PROPOSED  ' +
        c.answer.rule +
        ' · ' +
        expression(c) +
        ' → ' +
        c.got +
        ' · ' +
        c.count +
        ' cases · ' +
        c.answer.source,
    )
  for (const a of new Set(s.kept.map((r) => r.answer))) {
    const checks = s.kept.filter((c) => c.answer === a)
    const partial = checks.length < a.cases.length
    const count = checks[0].count
    const summary = partial
      ? checks.length + ' of ' + a.cases.length + ' calls matched'
      : count
        ? count + (count === 1 ? ' case' : ' cases')
        : checks.length + (checks.length === 1 ? ' call' : ' calls')
    lines.push(
      (partial ? 'PARTIAL  ' : a.cases.length ? 'HOLDS  ' : 'EXAMPLE ONLY  ') +
        a.rule +
        ' · ' +
        (a.scope ?? 'exact calls') +
        ' · ' +
        a.by +
        ' · ' +
        a.source +
        ' · ' +
        summary,
    )
  }
  for (const f of s.free) {
    const a = f.answer
    lines.push(
      'FREE TO CHANGE  ' +
        [a.rule, a.scope, a.by, a.source, f.id].filter(Boolean).join(' · ') +
        (a.within === 'any' ? ' · any return value' : ' · within ' + a.within) +
        (f.added ? ' · recorded in this change' : '') +
        (f.differ === undefined ? ' · run jibe ask to see if this change fits' : ''),
    )
    if (f.example)
      lines.push(
        '  ' +
          f.differ +
          (f.differ === 1 ? ' call differs' : ' calls differ') +
          ', for example ' +
          f.example.call +
          '  ' +
          f.example.before +
          ' → ' +
          f.example.after,
      )
  }
  for (const q of s.questions) {
    lines.push(
      (q.example.origin === 'generated' ? 'REVIEW GENERATED INPUT  ' : 'ASK  ') +
        q.example.call +
        '  ' +
        q.example.before +
        ' → ' +
        q.example.after + '  [' + q.example.origin + ']',
    )
    lines.push('  ' + q.exports[0] + ' · ' + q.open + (q.open === 1 ? ' open call' : ' open calls in this group'))
    if (q.exports.length > 1) lines.push('  One change reaches ' + q.exports.length + ' exports.')
    for (const r of q.related) lines.push('  Already decided for the same export: ' + r)
    lines.push('  recall: ' + q.recall.query)
  }
  if (s.blind) lines.push('NO EVIDENCE for ' + s.blind + ' exports. A question there would go unasked.')
  for (const g of s.gaps) lines.push('UNCHECKED  ' + g)
  return lines.join('\n') || 'No decisions recorded or differing calls found.'
}
