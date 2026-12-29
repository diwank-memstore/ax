import { AssertionError } from 'node:assert'
import { fork } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { run, type EventData } from 'node:test'
import { pathToFileURL } from 'node:url'

export type Case = {
  file: string
  name: string
  line: number
  column: number
  status: 'pass' | 'assertion' | 'unknown'
  reason: string
}

const unknown = (file: string, reason: string): Case => ({
  file,
  name: '(file)',
  line: 0,
  column: 0,
  status: 'unknown',
  reason,
})

// Each file already has its own process. Running in that process keeps the
// original errors available and lets the parent stop even a synchronous loop.
function collect(file: string) {
  const tree = process.cwd()
  const clean = (s: string) => s.replaceAll(tree, '<repo>')
  const stack: { name: string; children: boolean }[] = []
  const stream = run({ files: [resolve(file)], isolation: 'none' })
  // Send completed tests immediately, before the next test can hang.
  stream.on('test:start', ({ nesting, name }) => {
    if (nesting) stack[nesting - 1].children = true
    stack[nesting] = { name, children: false }
  })
  stream.on('test:pass', (d) => record(d, true))
  stream.on('test:fail', (d) => record(d, false))
  stream.on('test:summary', () => process.send!('done'))
  stream.resume()

  function record(d: EventData.TestPass | EventData.TestFail, passed: boolean) {
    const error = ('error' in d.details ? d.details.error : undefined) as
      | (Error & { failureType?: string })
      | undefined
    const parent = stack[d.nesting]?.children
    stack.length = d.nesting
    const hook = error?.failureType === 'hookFailed'
    const detail = hook && error.cause instanceof Error ? error.cause.message : error?.message
    const message =
      (hook ? 'Hook failed. ' : '') +
      clean(String(detail || error || 'Test failed'))
        .trim()
        .slice(0, 700)
    // Node emits a synthetic file pass when it did not discover any tests.
    if (d.name === d.file) {
      process.send!(unknown(file, passed ? 'No tests ran in this file' : message))
      return
    }
    const row: Case = {
      file: d.file ? relative(tree, d.file).replaceAll('\\', '/') : file,
      name: clean([...stack.map((s) => s.name), d.name].join(' > ')),
      line: d.line ?? 0,
      column: d.column ?? 0,
      status: 'unknown',
      reason: '',
    }
    if (d.skip === true || typeof d.skip === 'string') row.reason = 'Skipped'
    else if (d.todo === true || typeof d.todo === 'string') row.reason = 'TODO'
    else if (parent && (passed || error?.failureType === 'subtestsFailed')) return
    else if (d.details.type === 'suite' || parent) row.reason = passed ? 'Empty suite' : message
    else if (!d.file || !row.line || !row.column || d.details.type !== 'test')
      row.reason = error ? message : 'Missing test location'
    else if (passed) row.status = 'pass'
    else {
      // Assertions in beforeEach/afterEach also carry ERR_ASSERTION.
      if (error?.failureType === 'testCodeFailure' && error.cause instanceof AssertionError)
        row.status = 'assertion'
      row.reason = message
    }
    process.send!(row)
  }
}

if (process.send && process.argv[1] === import.meta.filename) collect(process.argv[2])

async function runFile(
  tree: string,
  file: string,
  hook: string,
  worker: string,
  leaks: string,
  loaded: string | undefined,
  ms: number,
) {
  // Import this here, because the copy of this file that runs the tests is alone in its folder.
  const { stopWithJibe } = await import('./interrupt.ts')
  return new Promise<Case[]>((done) => {
    const child = fork(worker, [file], {
      cwd: tree,
      execArgv: ['--experimental-transform-types', '--import', pathToFileURL(hook).href],
      env: {
        ...process.env,
        NODE_TEST_CONTEXT: undefined,
        OPENAI_API_KEY: undefined,
        TZ: 'UTC',
        NO_COLOR: '1',
        NODE_NO_WARNINGS: '1',
        JIBE_LEAKS: leaks,
        JIBE_LOADED: loaded,
      },
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    })
    stopWithJibe(child)
    const rows: Case[] = []
    let complete = false
    let issue = ''
    let stderr = ''
    let bytes = 0
    const stop = (why: string) => {
      issue = why
      child.kill('SIGKILL')
    }
    const timer = setTimeout(() => stop('Test run timed out'), ms)
    child.stderr!.setEncoding('utf8').on('data', (s) => {
      if (stderr.length < 2000) stderr += s.slice(0, 2000 - stderr.length)
    })
    child.on('message', (row: Case | 'done') => {
      if (issue) return
      if (complete) return stop('Unexpected data after test summary')
      if (row === 'done') {
        complete = true
        return
      }
      if (
        !row ||
        typeof row.file !== 'string' ||
        typeof row.name !== 'string' ||
        !Number.isInteger(row.line) ||
        !Number.isInteger(row.column) ||
        !['pass', 'assertion', 'unknown'].includes(row.status) ||
        typeof row.reason !== 'string'
      )
        return stop('Malformed test result')
      bytes += Buffer.byteLength(JSON.stringify(row))
      if (bytes > 4 * 1024 * 1024) return stop('Test results exceeded 4 MiB')
      rows.push(row)
    })
    child.on('error', (e) => {
      issue = e.message
    })
    child.on('exit', () => child.stderr!.destroy())
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (!issue && (code !== 0 || !complete)) {
        const detail = stderr.replaceAll(tree, '<repo>').trim().slice(0, 400)
        const reason = complete ? 'Test runner exited abnormally' : 'Test runner exited without a summary'
        issue = (reason + ' (' + (signal || code) + ') ' + detail).trim()
      }
      if (issue || !rows.length) rows.push(unknown(file, issue || 'No tests ran in this file'))
      done(rows)
    })
  })
}

export async function runTests(
  tree: string,
  files: string[],
  hook: string,
  timeoutMs: number,
  starting: (file: string) => void = () => {},
  loaded?: string, // a file that receives the path of each repository module the tests load
): Promise<Case[]> {
  const dir = mkdtempSync(join(dirname(hook), 'jibe-tests-'))
  const worker = join(dir, 'runner.mts')
  const leaks = join(dir, 'leaks')
  const rows: Case[] = []
  const deadline = Date.now() + timeoutMs
  try {
    // Keep the runner out of the live checkout seen by the import guard.
    copyFileSync(import.meta.filename, worker)
    for (const file of files) {
      const ms = deadline - Date.now()
      if (ms <= 0) {
        rows.push(unknown(file, 'Test run timed out before this file'))
        continue
      }
      starting(file)
      writeFileSync(leaks, '')
      const cases = await runFile(tree, file, hook, worker, leaks, loaded, ms)
      const leaked = readFileSync(leaks, 'utf8').split('\n')[0]
      for (const row of cases) {
        if (leaked) {
          row.status = 'unknown'
          row.reason = 'Loaded the live checkout through ' + leaked
        }
        rows.push(row)
      }
    }
    return rows
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
