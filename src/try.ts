import { isUtf8 } from 'node:buffer'
import { execFileSync, spawn } from 'node:child_process'
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

export type Run = { code: number | null; out: string; err: string; leaked: string; incomplete?: string }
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
export async function tryBoth(cwd: string, ref: string, source: string): Promise<Trial> {
  const git = (args: string[], env = {}) =>
    execFileSync('git', args, {
      cwd,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 180_000_000,
    }).toString()
  const root = realpathSync(git(['rev-parse', '--show-toplevel']).trimEnd())
  const base = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).trim()
  const list = (...args: string[]) => git(['-C', root, 'ls-files', '-z', ...args]).split('\0')
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'ax-try-')))
  const trees = { before: join(temp, 'before'), after: join(temp, 'after') }
  try {
    // A private index leaves the caller's index, checkout and branch alone.
    const env = { GIT_INDEX_FILE: join(temp, 'index') }
    git(['-C', root, 'read-tree', base], env)
    git(['-C', root, 'checkout-index', '-a', '--prefix=' + trees.before + '/'], env)
    for (const file of new Set(list('-co', '--exclude-standard').filter(Boolean))) {
      const from = join(root, file),
        to = join(trees.after, file)
      const stat = lstatSync(from, { throwIfNoEntry: false })
      if (!stat?.isFile() && !stat?.isSymbolicLink()) continue
      mkdirSync(dirname(to), { recursive: true })
      if (stat.isSymbolicLink()) symlinkSync(readlinkSync(from), to)
      else copyFileSync(from, to)
    }
    const deps = list('-oi', '--exclude-standard', '--directory')
      .map((p) => p.replace(/\/$/, ''))
      .filter((p) => basename(p) === 'node_modules')
    for (const tree of Object.values(trees))
      for (const dep of deps) {
        mkdirSync(dirname(join(tree, dep)), { recursive: true })
        symlinkSync(join(root, dep), join(tree, dep))
      }
    const hook = join(temp, 'hook.mjs')
    writeFileSync(hook, guard(root))
    const at = relative(root, realpathSync(cwd))
    const run = (tree: string) => observe(tree, at, source, hook)
    const [b1, a1] = await Promise.all([run(trees.before), run(trees.after)])
    const [b2, a2] = await Promise.all([run(trees.before), run(trees.after)])
    const notes: string[] = []
    if (deps.length) notes.push('Both sides used the dependencies installed in this checkout.')
    return { ref, base, probe: source, ...judge([b1, b2], [a1, a2]), before: b1, after: a1, notes }
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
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
const stdoutLimit = 8 * 1024 * 1024
const diagnosticLimit = 200_000

function observe(tree: string, at: string, source: string, hook: string): Promise<Run> {
  const file = join(tree, at, '.ax-probe.mts')
  const leaks = join(tree, '.ax-leaks')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, source)
  writeFileSync(leaks, '')
  return new Promise((done) => {
    const child = spawn(process.execPath, [...flags, '--import', pathToFileURL(hook).href, file], {
      cwd: dirname(file),
      env: { ...process.env, TZ: 'UTC', NO_COLOR: '1', NODE_NO_WARNINGS: '1', AX_LEAKS: leaks },
      timeout: 20_000,
      killSignal: 'SIGKILL',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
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
      if (bytes > stdoutLimit) return done({ ...run, incomplete: 'Probe stdout exceeded the 8 MiB limit' })
      const out = Buffer.concat(chunks, bytes)
      if (!isUtf8(out)) return done({ ...run, incomplete: 'Probe stdout is not valid UTF-8' })
      done({ ...run, out: clean(out.toString()) })
    })
  })
}

const guard = (root: string) => `import { registerHooks } from 'node:module'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = ${JSON.stringify(root + '/')}
registerHooks({
  // TypeScript sources often name their compiled neighbour, './x.js' for x.ts.
  resolve(name, context, next) {
    try {
      return next(name, context)
    } catch (e) {
      if (!/^\\.\\.?\\/.*\\.[mc]?js$/.test(name)) throw e
      return next(name.replace(/js$/, 'ts'), context)
    }
  },
  load(url, context, next) {
    if (url.startsWith('file:')) {
      const path = fileURLToPath(url)
      if (path.startsWith(root) && !path.slice(root.length).includes('node_modules/'))
        appendFileSync(process.env.AX_LEAKS, path.slice(root.length) + '\\n')
    }
    return next(url, context)
  },
})
`

// Keep unchanged lines out of the way even when one side prints more of them.
export function lineDiff(before: string, after: string) {
  const [b, a] = [before, after].map((s) => s.trimEnd().split('\n', 1500))
  const best = Array.from({ length: b.length + 1 }, () => new Uint16Array(a.length + 1))
  for (let i = b.length - 1; i >= 0; i--)
    for (let j = a.length - 1; j >= 0; j--)
      best[i][j] = b[i] === a[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
  const out: string[] = []
  for (let i = 0, j = 0; i < b.length || j < a.length; ) {
    if (i < b.length && j < a.length && b[i] === a[j]) i++, j++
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

export function describe(t: Trial, expected?: string) {
  const lines = [t.verdict.toUpperCase() + '  ' + t.base.slice(0, 9) + ' → checkout']
  if (t.why) lines.push(t.why)
  const failure = (r: Run) =>
    r.err.split('\n').find((l) => /^\w*(Error|Exception)\b.*: /.test(l.trim())) || r.err.slice(0, 200)
  if (t.verdict === 'no evidence' && t.before.code) lines.push('  ' + failure(t.before))
  if (t.verdict === 'one side failed')
    for (const side of ['before', 'after'] as const)
      lines.push('  ' + side + '  ' + (t[side].code ? failure(t[side]) : t[side].out.slice(0, 300)))
  if (t.verdict === 'different') {
    const changes = lineDiff(t.before.out, t.after.out)
    const preview = changes.slice(0, 24)
    if (!preview.length || preview.some((line) => line.length > 300 || line.trimEnd() !== line)) {
      lines.push(...firstDifference(t.before.out, t.after.out))
    } else {
      for (const line of preview) lines.push('  ' + line)
      if (changes.length > 24) lines.push('  … ' + (changes.length - 24) + ' more. Use --json for all output.')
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
        ? 'As you predicted.'
        : 'SURPRISE. You predicted ' + expected + '. Explain this before calling the change done.',
    )
  return [...lines, ...t.notes].join('\n')
}
