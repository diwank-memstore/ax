import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { KnownError } from './errors.ts'

// This is a data-only subset of MDX. Parsing a decision never imports the document.
export type Entry = {
  rule: string
  why?: string
  by: string
  source: string
  on: string
  expr: string
  want: string
  reject?: string
}
const suffix = '.decisions.mdx'
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16_000_000 })

function section(e: Entry) {
  const lines = ['## ' + e.rule, '']
  if (e.why) lines.push(e.why, '')
  lines.push('- By ' + e.by, '- Source ' + e.source, '- On ' + e.on, '', '```decision', e.expr, 'returns ' + e.want)
  if (e.reject !== undefined) lines.push('rejects ' + e.reject)
  return [...lines, '```', ''].join('\n')
}

export function parse(path: string, text: string): Entry[] {
  const fail = (): never => {
    throw new KnownError('Invalid decision in ' + path + '. See jibe answer --help.')
  }
  const blocks = text
    .replace(/\r\n/g, '\n')
    .trimEnd()
    .split(/\n(?=## )/)
  return blocks.map((block) => {
    const lines = block.split('\n').filter((s) => s.trim())
    const field = (prefix: string) => {
      const line = lines.shift()
      if (!line?.startsWith(prefix) || !line.slice(prefix.length).trim()) return fail()
      return line.slice(prefix.length)
    }
    const rule = field('## ')
    const why = lines[0]?.startsWith('- By ') ? undefined : field('')
    const by = field('- By '),
      source = field('- Source '),
      on = field('- On ')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || lines.shift() !== '```decision') return fail()
    const expr = field(''),
      want = field('returns ')
    const reject = lines[0]?.startsWith('rejects ') ? field('rejects ') : undefined
    if (lines.shift() !== '```' || lines.length) return fail()
    for (const s of [rule, why, by, source]) {
      if (s && /[<>{}\p{Cc}\p{Cf}]/u.test(s)) fail()
    }
    if (why && /^\s*(?:import |export |```|~~~|#)/.test(why)) fail()
    return { rule, why, by, source, on, expr, want, reject }
  })
}

function local(root: string, path: string) {
  const full = join(root, path)
  const stat = lstatSync(full, { throwIfNoEntry: false })
  if (!stat) return
  if (!stat.isFile() || realpathSync(full) !== full) throw new KnownError('Expected a regular file at ' + path)
  return readFileSync(full, 'utf8')
}

// Inside a book, calls use paths relative to its SPEC.mdx. Compare both Git
// snapshots in repository coordinates, even if a book moved or was deleted.
function bookPrefix(path: string, has: (file: string) => boolean) {
  for (let i = path.lastIndexOf('/'); i > 0; i = path.lastIndexOf('/', i - 1)) {
    const prefix = path.slice(0, i + 1)
    if (has(prefix + 'SPEC.mdx')) return prefix
  }
  return ''
}

export function entries(root: string, base: string) {
  function collect(
    paths: Set<string>,
    read: (file: string) => string | undefined,
    has: (file: string) => boolean,
  ) {
    return [...paths]
      .filter((p) => p.endsWith(suffix))
      .flatMap((path) => {
        const text = read(path)
        if (text === undefined) return []
        const prefix = bookPrefix(path, has)
        return parse(path, text).map((e) => ({ ...e, expr: prefix + e.expr }))
      })
  }
  const before = new Set(git(root, 'ls-tree', '-r', '-z', '--name-only', base).split('\0'))
  const after = new Set(
    git(root, 'ls-files', '-co', '-z', '--exclude-standard', '--', '*' + suffix).split('\0'),
  )
  const old = collect(
    before,
    (p) => git(root, 'show', base + ':' + p),
    (p) => before.has(p),
  )
  const now = collect(
    after,
    (p) => local(root, p),
    (p) => local(root, p) !== undefined,
  )
  return { old, now }
}

export function append(root: string, module: string, entry: Entry) {
  const path = module.replace(/\.[^.]+$/, suffix)
  const full = join(root, path)
  if (
    realpathSync(dirname(full)) !== dirname(full) ||
    spawnSync('git', ['check-ignore', '--', path], { cwd: root }).status !== 1
  )
    throw new KnownError('Cannot write a decision through a link or to an ignored path')
  const prefix = bookPrefix(path, (p) => local(root, p) !== undefined)
  if (!entry.expr.startsWith(prefix)) throw new KnownError('Expected a call within ' + prefix)
  entry = { ...entry, expr: entry.expr.slice(prefix.length) }
  const body = section(entry)
  if (Object.values(entry).some((s) => s && /[\r\n]/.test(s))) throw new KnownError('Use single-line fields.')
  parse(path, body)
  const prior = local(root, path)
  if (prior !== undefined && parse(path, prior).some((e) => e.expr === entry.expr))
    throw new KnownError('A decision for this call already exists in ' + path)
  appendFileSync(full, (prior === undefined ? '' : prior.endsWith('\n') ? '\n' : '\n\n') + body)
  return path
}
