import { testPath } from './paths.ts'
import { spawnSync } from 'node:child_process'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serialize } from 'node:v8'
import { typescript } from './compiler.ts'

type Observation = { ok: boolean; text: string }
type Unit = { code: string; imports: Record<string, string> }
const worker = fileURLToPath(new URL('./worker.cjs', import.meta.url))
type Transpiled = { source: string; code: string; refs: string[] }
const cache = new WeakMap<Record<string, string>, Map<string, Transpiled>>()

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

// Only collect relative modules reachable from emitted runtime imports.
// The worker instantiates a module lazily when require actually runs.
function collect(files: Record<string, string>, entry: string, includeTests: boolean) {
  const ts = typescript()
  const units = new Map<string, Unit>()
  const queue = new Set([entry])
  if (!cache.has(files)) cache.set(files, new Map())
  const parsed = cache.get(files)!
  for (const file of queue) {
    if (units.size >= 160) throw Error('Module limit exceeded')
    if (!Object.hasOwn(files, file) || /\.d\.[cm]?ts$/i.test(file) || (!includeTests && testPath(file)))
      throw Error('Unsupported source ' + file)
    if (parsed.get(file)?.source !== files[file]) {
      const compiled = ts.transpileModule(files[file], {
        fileName: file,
        reportDiagnostics: true,
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      })
      if (compiled.diagnostics?.some((d) => d.category === ts.DiagnosticCategory.Error))
        throw Error('Unable to transpile ' + file)
      const code = compiled.outputText
      const refs = ts.preProcessFile(code, true, true).importedFiles.map((ref) => ref.fileName)
      parsed.set(file, { source: files[file], code, refs })
    }
    const { code, refs } = parsed.get(file)!
    const imports: Record<string, string> = Object.create(null)
    for (const ref of refs) {
      const resolved = resolve(files, file, ref)
      if (resolved) {
        imports[ref] = resolved
        queue.add(resolved)
      }
    }
    units.set(file, { code, imports })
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
  const skip = (text: string) => inputs.map(() => ({ ok: false, text }))
  if (!inputs.length) return []
  try {
    const input = serialize({ units: collect(files, file, includeTests), file, name, inputs })
    const proc = spawnSync(
      process.execPath,
      ['--permission', '--allow-fs-read=' + worker, '--max-old-space-size=96', worker],
      {
        input,
        timeout: 5000,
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
