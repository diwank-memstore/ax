import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, lstatSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'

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
const suffix = '.ax.mdx'
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16_000_000 })

function section(e: Entry) {
  const lines = ['## ' + e.rule, '']
  if (e.why) lines.push(e.why, '')
  lines.push('- By ' + e.by, '- Source ' + e.source, '- On ' + e.on, '', '```ax', e.expr, 'returns ' + e.want)
  if (e.reject !== undefined) lines.push('rejects ' + e.reject)
  return [...lines, '```', ''].join('\n')
}

export function parse(path: string, text: string): Entry[] {
  const fail = (): never => {
    throw Error('Invalid decision in ' + path + '. See ax answer --help.')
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || lines.shift() !== '```ax') return fail()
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
  if (!stat.isFile() || realpathSync(full) !== full) throw Error('Expected a regular file at ' + path)
  return readFileSync(full, 'utf8')
}

export function entries(root: string, base: string) {
  const paths = (list: string) => list.split('\0').filter((f) => f.endsWith(suffix))
  const old = paths(git(root, 'ls-tree', '-r', '-z', '--name-only', base)).flatMap((p) =>
    parse(p, git(root, 'show', base + ':' + p)),
  )
  const now = paths(git(root, 'ls-files', '-co', '-z', '--exclude-standard', '--', '*' + suffix)).flatMap(
    (p) => {
      const text = local(root, p)
      return text === undefined ? [] : parse(p, text)
    },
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
    throw Error('Cannot write a decision through a link or to an ignored path')
  const body = section(entry)
  if (Object.values(entry).some((s) => s && /[\r\n]/.test(s))) throw Error('Use single-line fields.')
  parse(path, body)
  const prior = local(root, path)
  if (prior !== undefined && parse(path, prior).some((e) => e.expr === entry.expr))
    throw Error('A decision for this call already exists in ' + path)
  appendFileSync(full, (prior === undefined ? '' : prior.endsWith('\n') ? '\n' : '\n\n') + body)
  return path
}
