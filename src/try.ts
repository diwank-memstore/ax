import { isUtf8 } from 'node:buffer'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { unproven } from './behind.ts'
import { withCopies } from './copies.ts'
import { stopWithJibe } from './interrupt.ts'
import { progress } from './progress.ts'
import { pathToFileURL } from 'node:url'

export type Run = {
  code: number | null
  out: string
  err: string
  leaked: string
  incomplete?: string
  late?: true // ran out of time
}
// Run a probe through another command, such as a sandbox. The leak log must be
// somewhere that command lets the probe write. env may set JIBE_LOADED to a file
// that receives the path of each repository module the probe loads.
export type Launch = { wrap: string[]; env: NodeJS.ProcessEnv; leaks: string }
export type Verdict = 'different' | 'same' | 'one side failed' | 'no evidence'
export type Trial = {
  ref: string
  base: string
  probe: string
  verdict: Verdict
  why: string // why there is no evidence, empty otherwise
  before: Run
  after: Run
  notes: string[]
}

// Two copies of the repository, one probe. The author of a change knows which
// inputs matter. This supplies the part they cannot do by reading the code.
// A probe from a file in the repository keeps its relative imports. Any other
// probe runs as if it were in the current folder.
export async function tryBoth(cwd: string, ref: string, source: string, file?: string): Promise<Trial> {
  return withCopies(
    cwd,
    ref,
    () => false,
    async ({ before, after, hook, root, at, notes, base }) => {
      const home = file && relative(root, dirname(realpathSync(file)))
      const from = home === undefined || home.startsWith('..') ? at : home
      const run = (tree: string) => observe(tree, at, source, hook, undefined, from)
      progress('Running the probe on both versions')
      const [b1, a1] = await Promise.all([run(before), run(after)])
      progress('Running it again to see if the result is stable')
      const [b2, a2] = await Promise.all([run(before), run(after)])
      progress()
      return { ref, base, probe: source, ...judge([b1, b2], [a1, a2]), before: b1, after: a1, notes }
    },
  )
}

export function judge(before: Run[], after: Run[]): { verdict: Verdict; why: string } {
  const none = (why: string) => ({ verdict: 'no evidence' as const, why })
  const all = [...before, ...after]
  for (const run of all) if (run.incomplete) return none(run.incomplete)
  // A linked workspace package can resolve to the live checkout from both
  // copies. The two sides would then agree because they ran the same code.
  const leak = all.find((r) => r.leaked)
  if (leak) return none('Both copies loaded the live checkout through ' + leak.leaked)
  for (const [x, y] of [before, after])
    if (x.out !== y.out || x.code !== y.code) return none('Unstable across two runs')
  const [b, a] = [before[0], after[0]]
  if (b.code !== 0 && a.code !== 0) return none('The probe failed on both sides')
  if (b.code !== 0 || a.code !== 0) return { verdict: 'one side failed', why: '' }
  if (!b.out.trim() && !a.out.trim()) return none('The probe printed nothing')
  return { verdict: b.out === a.out ? 'same' : 'different', why: '' }
}

// Enums and constructor parameter properties need a transform, not just stripping.
const flags = ['--experimental-transform-types']
// Node shortens what console prints, such as an object three levels down to
// [Object]. A change in there would look the same on both sides. Print it all.
// Code that calls util.inspect itself keeps its usual text, except that Node has
// only one limit for buffers, so those are in full everywhere.
const inFull = `import buffer from 'node:buffer'
import { Console } from 'node:console'
const inspectOptions = { depth: null, maxArrayLength: null, maxStringLength: null }
const { stdout, stderr } = process
Object.assign(console, new Console({ stdout, stderr, inspectOptions }))
buffer.INSPECT_MAX_BYTES = Infinity`
export const printInFull = ['--import', 'data:text/javascript,' + encodeURIComponent(inFull)]
const stdoutLimit = 8 * 1024 * 1024
const tooLong = 'Probe stdout exceeded the 8 MiB limit. Print only the part you want to compare.'
const seconds = 20
const diagnosticLimit = 200_000

export function observe(
  tree: string,
  at: string,
  source: string,
  hook: string,
  launch?: Launch,
  from = at,
): Promise<Run> {
  const leaks = launch?.leaks ?? join(tree, '.jibe-leaks')
  const file = join(tree, from, '.jibe-probe.mts')
  const cwd = join(tree, at)
  for (const folder of [cwd, dirname(file)]) mkdirSync(folder, { recursive: true })
  writeFileSync(file, source)
  writeFileSync(leaks, '')
  const command = [process.execPath, ...flags, ...printInFull, '--import', pathToFileURL(hook).href, file]
  const argv = [...(launch?.wrap ?? []), ...command]
  const env = launch?.env ?? {
    ...process.env,
    OPENAI_API_KEY: undefined,
    NODE_TEST_CONTEXT: undefined,
    JIBE_LOADED: undefined, // set if a test that jibe is running calls jibe
  }
  return new Promise((done) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: {
        ...env,
        TZ: 'UTC',
        NO_COLOR: '1',
        NODE_NO_WARNINGS: '1',
        JIBE_LEAKS: leaks,
      },
      timeout: seconds * 1000,
      killSignal: 'SIGKILL',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    stopWithJibe(child)
    // A UTF-8 character or repository path can span pipe reads.
    const chunks: Buffer[] = []
    let bytes = 0
    let err = ''
    child.stdout.on('data', (chunk: Buffer) => {
      if (bytes > stdoutLimit) return
      bytes += chunk.length
      if (bytes > stdoutLimit) child.kill('SIGKILL')
      else chunks.push(chunk)
    })
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      if (err.length < diagnosticLimit) err += chunk
    })
    const clean = (s: string) => s.replaceAll(tree, '<repo>')
    child.on('error', (e) => done({ code: null, out: '', err: String(e), leaked: '' }))
    child.on('close', (code) => {
      const leaked = readFileSync(leaks, 'utf8').split('\n')[0]
      const run = { code, out: '', err: clean(err).slice(0, diagnosticLimit), leaked }
      if (bytes > stdoutLimit) return done({ ...run, incomplete: tooLong })
      const late = code === null && child.killed && { late: true as const }
      const out = Buffer.concat(chunks, bytes)
      if (!late && !isUtf8(out)) return done({ ...run, incomplete: 'Probe stdout is not valid UTF-8' })
      done({ ...run, out: clean(out.toString()), ...late })
    })
  })
}

// Keep unchanged lines out of the way even when one side prints more of them.
export function lineDiff(before: string, after: string) {
  const [b, a] = [before, after].map((s) => s.trimEnd().split('\n', 1500))
  const best = Array.from({ length: b.length + 1 }, () => new Uint16Array(a.length + 1))
  for (let i = b.length - 1; i >= 0; i--)
    for (let j = a.length - 1; j >= 0; j--)
      best[i][j] = b[i] === a[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
  const out: string[] = []
  for (let i = 0, j = 0; i < b.length || j < a.length; ) {
    if (i < b.length && j < a.length && b[i] === a[j]) (i++, j++)
    else if (i < b.length && (j === a.length || best[i + 1][j] >= best[i][j + 1])) out.push('- ' + b[i++])
    else out.push('+ ' + a[j++])
  }
  return out
}

// A line preview can hide a long common prefix or trim the only difference.
function firstDifference(before: string, after: string) {
  let i = 0
  for (const char of before) {
    if (!after.startsWith(char, i)) break
    i += char.length
  }
  const byte = Buffer.byteLength(before.slice(0, i)) + 1
  const excerpt = (s: string) => JSON.stringify(s.slice(i, i + 80))
  return [
    '  First differing character starts at byte ' + byte + '. Use --json for all output.',
    '  - ' + excerpt(before),
    '  + ' + excerpt(after),
  ]
}

// newer means the base has code that this checkout lacks. See newerCode.
export function trialExit(t: Trial, expected?: string, newer = false) {
  if (t.verdict === 'no evidence') return 3
  if (expected && expected !== t.verdict) return 1
  return expected === 'different' && newer ? 3 : 0
}

export function describe(t: Trial, expected?: string, newer = false) {
  const lines = [t.verdict.toUpperCase() + '  ' + t.base.slice(0, 9) + ' → checkout']
  if (t.why) lines.push(t.why)
  const failure = (r: Run) =>
    r.late
      ? 'Still running after ' + seconds + ' seconds, so jibe stopped it'
      : r.err.split('\n').find((l) => /^\w*(Error|Exception)\b.*: /.test(l.trim())) || r.err.slice(0, 200)
  if (t.verdict === 'no evidence' && (t.before.code || t.before.late)) lines.push('  ' + failure(t.before))
  if (t.verdict === 'one side failed')
    for (const side of ['before', 'after'] as const)
      lines.push('  ' + side + '  ' + (t[side].code === 0 ? t[side].out.slice(0, 300).trimEnd() : failure(t[side])))
  if (t.verdict === 'different') {
    const changes = lineDiff(t.before.out, t.after.out)
    const preview = changes.slice(0, 24)
    if (!preview.length || preview.some((line) => line.length > 300 || line.trimEnd() !== line)) {
      lines.push(...firstDifference(t.before.out, t.after.out))
    } else {
      for (const line of preview) lines.push('  ' + line)
      if (changes.length > 24)
        lines.push('  … ' + (changes.length - 24) + ' more. Use --json for all output.')
    }
  }
  if (t.verdict === 'same') {
    let count = 1
    for (const c of t.before.out.trimEnd()) if (c === '\n') count++
    lines.push(count + ' printed lines agree')
  }
  if (expected && t.verdict !== 'no evidence')
    lines.push(
      t.verdict === expected
        ? trialExit(t, expected, newer)
          ? unproven(t.ref)
          : 'As you predicted.'
        : 'SURPRISE. You predicted ' + expected + '. Explain this before calling the change done.',
    )
  return [...lines, ...t.notes].join('\n')
}
