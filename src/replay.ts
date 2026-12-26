import { testPath } from './paths.ts'
import type ts from 'typescript'
import { spawnSync } from 'node:child_process'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serialize } from 'node:v8'
import { typescript } from './compiler.ts'
import { KnownError } from './errors.ts'

type Observation = { ok: boolean; text: string; late?: 'waiting' | 'slow' }
// How long one call may take, when to stop starting calls in the first and the
// second pass, and when to end the process. All in milliseconds.
type Limits = { call: number; first: number; both: number; process: number; once?: true }
const quick: Limits = { call: 120, first: 1900, both: 3900, process: 5000 }
// For a second try. Stop at the first call that is late again, since the rest
// probably would be too.
const patient: Limits = { call: 1000, first: 2500, both: 5000, process: 9000, once: true }
type Unit = { code: string; imports: Record<string, string>; packages: string[] }
const worker = fileURLToPath(new URL('./worker.cjs', import.meta.url))
type Transpiled = { source: string; code: string; refs: string[]; bound: string[] }
const cache = new WeakMap<Record<string, string>, { parsed: Map<string, Transpiled>; ours: Set<string> }>()

function resolve(files: Record<string, string>, file: string, request: string) {
  if (!/^\.\.?\//.test(request)) return
  const path = posix.join(posix.dirname(file), request)
  if (path.startsWith('../')) return
  const stem = path.replace(/\.[mc]?jsx?$/, '')
  for (const key of [
    path,
    stem + '.ts',
    stem + '.tsx',
    stem + '.mts',
    stem + '.cts',
    stem + '.js',
    path + '/index.ts',
    path + '/index.tsx',
    path + '/index.js',
  ]) {
    if (Object.hasOwn(files, key)) return key
  }
}

// These modules must exist for the file to load, and the code can only see them
// through the names it imports. A bare import runs for its side effects, and a
// require call can be a test for whether the package is there.
function boundImports(source: ts.SourceFile) {
  const ts = typescript()
  const bound = new Set(['react/jsx-runtime']) // TypeScript adds this one to a file with JSX.
  const bare = new Set<string>()
  for (const s of source.statements) {
    if (!ts.isImportDeclaration(s) && !ts.isExportDeclaration(s)) continue
    if (!s.moduleSpecifier || !ts.isStringLiteral(s.moduleSpecifier)) continue
    const names = ts.isExportDeclaration(s) || s.importClause
    ;(names ? bound : bare).add(s.moduleSpecifier.text)
  }
  return [...bound].filter((name) => !bare.has(name))
}

// A path alias such as utils/x can look like a package. The file behind it could
// set up state for other modules, so rule out a name or scope this repository uses.
function packageName(request: string, ours: Set<string>) {
  const [, scope, name] = /^(?:@(\w[\w.-]*)\/\w|(\w[\w.-]*)(?:\/|$))/.exec(request) ?? []
  return !!(scope || name) && !ours.has(scope || name)
}

// CommonJS has no import.meta. Give the worker a name it can refuse on use.
const importMeta: ts.TransformerFactory<ts.SourceFile> = (context) => {
  const ts = typescript()
  const visit = (n: ts.Node): ts.Node =>
    ts.isMetaProperty(n) && n.keywordToken === ts.SyntaxKind.ImportKeyword
      ? context.factory.createIdentifier('__import_meta')
      : ts.visitEachChild(n, visit, context)
  return (source) => ts.visitEachChild(source, visit, context)
}

// Only collect relative modules reachable from emitted runtime imports.
// The worker instantiates a module lazily when require actually runs.
function collect(files: Record<string, string>, entry: string, includeTests: boolean) {
  const ts = typescript()
  const units = new Map<string, Unit>()
  const queue = new Set([entry])
  if (!cache.has(files)) {
    const ours = new Set(Object.keys(files).flatMap((f) => f.replace(/\.\w+$/, '').split('/')))
    cache.set(files, { parsed: new Map(), ours })
  }
  const { parsed, ours } = cache.get(files)!
  for (const file of queue) {
    if (units.size >= 160) throw new KnownError('Loads more than 160 files, which is the most jibe diff runs')
    if (!Object.hasOwn(files, file)) throw new KnownError('There is no ' + file + ' to run')
    if (/\.d\.[cm]?ts$/i.test(file) || (!includeTests && testPath(file)))
      throw new KnownError('Loads ' + file + ', and jibe diff does not run tests or type declarations')
    if (parsed.get(file)?.source !== files[file]) {
      const compiled = ts.transpileModule(files[file], {
        fileName: file,
        reportDiagnostics: true,
        transformers: { before: [importMeta] },
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      })
      if (compiled.diagnostics?.some((d) => d.category === ts.DiagnosticCategory.Error))
        throw new KnownError('TypeScript could not read ' + file)
      const code = compiled.outputText
      const refs = ts.preProcessFile(code, true, true).importedFiles.map((ref) => ref.fileName)
      const bound = boundImports(ts.createSourceFile(file, files[file], ts.ScriptTarget.Latest))
      parsed.set(file, { source: files[file], code, refs, bound })
    }
    const { code, refs, bound } = parsed.get(file)!
    const imports: Record<string, string> = Object.create(null)
    for (const ref of refs) {
      const resolved = resolve(files, file, ref)
      if (resolved) {
        imports[ref] = resolved
        queue.add(resolved)
      }
    }
    units.set(file, { code, imports, packages: bound.filter((name) => packageName(name, ours)) })
  }
  return units
}

// For trusted repositories only. The child and vm bound resource usage and
// isolate module state. They are not a security boundary for hostile programs.
export function replay(
  files: Record<string, string>,
  file: string,
  name: string,
  inputs: unknown[][],
  includeTests = false,
): Observation[] {
  if (!inputs.length) return []
  let units: Map<string, Unit>
  try {
    units = collect(files, file, includeTests)
  } catch (e) {
    const text = e instanceof KnownError ? e.message : String(e)
    return inputs.map(() => ({ ok: false, text: text.slice(0, 200) }))
  }
  const rows = work({ units, file, name, inputs }, quick)
  // On a busy computer a quick call can run out of time while it waits for the
  // processor. Give only those more time, by themselves.
  const late = [...rows.keys()].filter((i) => rows[i].late === 'waiting')
  if (late.length) {
    // Bring a call that worked. The reverse pass needs two to notice a result
    // that depends on their order.
    const again = [...rows.keys()].filter((i) => rows[i].ok).slice(0, 1).concat(late)
    const second = work({ units, file, name, inputs: again.map((i) => inputs[i]) }, patient)
    for (const [i, row] of second.entries())
      if (late.includes(again[i]) && (row.ok || row.late || row.text.startsWith('Unstable'))) rows[again[i]] = row
  }
  return rows.map(({ ok, text }) => ({ ok, text }))
}

type Work = { units: Map<string, Unit>; file: string; name: string; inputs: unknown[][] }
function work(job: Work, limits: Limits): Observation[] {
  const { inputs } = job
  const skip = (text: string) => inputs.map(() => ({ ok: false, text }))
  try {
    const input = serialize({ ...job, limits })
    const proc = spawnSync(
      process.execPath,
      ['--permission', '--allow-fs-read=' + worker, '--max-old-space-size=96', worker],
      {
        input,
        timeout: limits.process,
        killSignal: 'SIGKILL',
        env: { TZ: 'UTC' },
        maxBuffer: 8 * 1024 * 1024,
        encoding: 'utf8',
      },
    )
    if (proc.error || proc.status !== 0)
      return skip('Worker stopped: ' + (proc.error?.message || proc.signal || proc.status))
    const rows = JSON.parse(proc.stdout)
    return Array.isArray(rows) && rows.length === inputs.length ? rows : skip('Incomplete worker results')
  } catch (e) {
    return skip(String(e).slice(0, 200))
  }
}
