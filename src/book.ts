import ts from 'typescript'
import { createHash } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, resolve, sep } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMdx from 'remark-mdx'
import { parse, type Entry } from './mdx.ts'
import { accepts, fromEntry } from './answers.ts'
import { inTemporaryFolder } from './interrupt.ts'
import { progress } from './progress.ts'
import { replay } from './replay.ts'
import { runTests, type Case } from './test-runner.ts'
import { KnownError } from './errors.ts'

type Node = {
  type: string
  name?: string
  value?: string
  depth?: number
  url?: string
  lang?: string
  children?: Node[]
  ordered?: boolean
  attributes?: { type: string; name: string; value: unknown }[]
}
type Status = 'pass' | 'fail' | 'unknown' | 'idle'
type Check = {
  call?: { id: string; args: unknown[] }
  name: string
  status: Status
  location?: string
  got?: string
  entry?: Entry
}
type Block = {
  kind: string
  tier?: Tier
  html?: string
  file?: string
  name?: string
  checks?: Check[]
  frames?: unknown[][]
  grid?: string
  columns?: number
  inputs?: unknown[]
  expect?: object
  step?: string
  start?: string
}
type Section = {
  bindings?: ReturnType<typeof binding>[]
  id: string
  title: string
  blocks: Block[]
  children: Section[]
}
type Files = Record<string, string>
const esc = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const content = (n: Node): string => (n.children || []).map(markdown).join('')
const plain = (n: Node): string => n.value ?? (n.children || []).map(plain).join('')

// Deliberately no import(), compiled JSX, raw HTML or expression evaluation.
function markdown(n: Node): string {
  switch (n.type) {
    case 'text':
      return esc(n.value!)
    case 'paragraph':
      return '<p>' + content(n) + '</p>'
    case 'strong':
    case 'emphasis':
    case 'listItem':
    case 'blockquote':
    case 'list': {
      const tag = {
        strong: 'strong',
        emphasis: 'em',
        listItem: 'li',
        blockquote: 'blockquote',
        list: n.ordered ? 'ol' : 'ul',
      }[n.type]
      return '<' + tag + '>' + content(n) + '</' + tag + '>'
    }
    case 'inlineCode':
      return '<code>' + esc(n.value!) + '</code>'
    case 'code':
      return (
        '<pre class="' +
        (/^(sh|bash|shell)$/.test(n.lang || '') ? 'sh' : 'ts') +
        '"><code>' +
        esc(n.value!) +
        '</code></pre>'
      )
    case 'break':
      return '<br>'
    case 'thematicBreak':
      return '<hr>'
    case 'link':
      if (!/^(#|https?:\/\/)/i.test(n.url || '')) throw new KnownError('Use a section anchor or an HTTP(S) link.')
      return '<a href="' + esc(n.url!) + '">' + content(n) + '</a>'
    default:
      throw new KnownError('Unsupported Markdown in SPEC.mdx (' + n.type + '). Use prose or a declared block.')
  }
}

function readTree(dir: string, out: string, prefix = '', files: Files = Object.create(null)) {
  if (prefix && lstatSync(join(dir, 'SPEC.mdx'), {throwIfNoEntry:false})?.isFile()) return files
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, e.name),
      key = prefix + e.name
    if (
      path === out ||
      e.name.startsWith('.') ||
      ['node_modules', 'dist', 'build', 'coverage'].includes(e.name)
    )
      continue
    if (e.isDirectory()) readTree(path, out, key + '/', files)
    else if (e.isFile() && (key === 'SPEC.mdx' || key.endsWith('.decisions.mdx') || /\.[cm]?[tj]sx?$/.test(key)))
      files[key] = readFileSync(path, 'utf8')
  }
  return files
}

function observe(files: Files, id: string, args: unknown[]) {
  const at = id.lastIndexOf('#')
  if (at < 1 || at === id.length - 1) throw new KnownError('Use module.ts#export for ' + id)
  return replay(files, id.slice(0, at), id.slice(at + 1), [args])[0]
}

function decisions(file: string, files: Files, run: boolean): Block {
  if (!file?.endsWith('.decisions.mdx') || !Object.hasOwn(files, file))
    throw new KnownError('Missing decision file ' + file)
  const checks = parse(file, files[file]).map((entry): Check => {
    const [call] = fromEntry(entry).cases
    const result = run ? observe(files, call.id, call.args) : undefined
    const status = !result ? 'idle' : !result.ok ? 'unknown' : accepts(call, result.text) ? 'pass' : 'fail'
    return { name: entry.rule, entry, status, got: result?.ok ? result.text : undefined }
  })
  return { kind: 'decisions', file, checks }
}

// A trace is a sequence of JSON values through two pure exports. Store only
// the requested projection and terminal assertion, never the whole state.
function trace(a: Files, html: string, files: Files, run: boolean): Block {
  const inputs = JSON.parse(a.inputs),
    expect = JSON.parse(a.expect),
    columns = Number(a.columns)
  if (
    !Array.isArray(inputs) ||
    inputs.length < 1 ||
    inputs.length > 64 ||
    !Number.isInteger(columns) ||
    columns < 1 ||
    columns > 16 ||
    !expect ||
    typeof expect !== 'object' ||
    Array.isArray(expect) ||
    !Object.keys(expect).length ||
    !a.grid ||
    !a.start ||
    !a.step
  )
    throw new KnownError('Trace needs start, step, 1–64 inputs, grid, 1–16 columns and expected fields.')
  const check: Check = { name: a.step, status: run ? 'unknown' : 'idle' }
  const block: Block = {
    kind: 'trace',
    start: a.start,
    grid: a.grid,
    step: a.step,
    inputs,
    expect,
    columns,
    html,
    checks: [check],
  }
  if (!run) return block
  let state: Record<string, unknown> = {}
  const frames: unknown[][] = []
  for (let i = -1; i < inputs.length; i++) {
    const result = i < 0 ? observe(files, a.start, []) : observe(files, a.step, [state, inputs[i]])
    if (!result?.ok) return block
    try {
      state = JSON.parse(result.text)
    } catch {
      return block
    }
    const view = state?.[a.grid]
    if (!Array.isArray(view) || !view.length || view.length > 256 || view.length % columns !== 0) return block
    frames.push(view)
  }
  const actual = Object.fromEntries(Object.keys(expect).map((k) => [k, state[k]]))
  check.status = isDeepStrictEqual(actual, expect) ? 'pass' : 'fail'
  check.got = JSON.stringify(actual)
  block.frames = frames
  return block
}

async function checkTests(root: string, blocks: Block[], files: Files, run: boolean) {
  const requested = [...new Set(blocks.map((b) => b.file!))].filter((f) => Object.hasOwn(files, f))
  let results: Case[] = []
  if (run && requested.length) {
    results = await inTemporaryFolder('jibe-view-', async (tmp) => {
      const hook = join(tmp, 'empty.mjs')
      writeFileSync(hook, '')
      const starting = (file: string) => progress('Running linked tests · ' + file)
      const rows = await runTests(root, requested, hook, 60_000, starting)
      progress()
      return rows
    })
  }
  for (const b of blocks) {
    const matches = results.filter((t) => t.file === b.file && (!b.name || t.name === b.name))
    b.checks = matches.map((t) => ({
      name: t.name,
      location: t.line ? t.file + '#L' + t.line : t.file,
      status: t.status === 'assertion' ? 'fail' : t.status,
    }))
    if (!matches.length) b.checks = [{ name: b.name || b.file!, status: run ? 'unknown' : 'idle' }]
  }
}

export async function compileBook(root: string, files: Files, run = false, includeSource = false) {
  const ids = new Set(
      'map book source changes history reader rail copy fold data proposal entries export drafts'.split(' '),
    ),
    sections: Section[] = [],
    stack: Section[] = [],
    used = new Set<string>()
  const sidecars = Object.keys(files).filter((f) => f.endsWith('.decisions.mdx'))
  const sources = ['SPEC.mdx', ...sidecars]
    .filter((f) => Object.hasOwn(files, f))
    .map((file) => ({ file, text: files[file] }))
  if (!sources.length) throw new KnownError('Write SPEC.mdx or record an executable decision in *.decisions.mdx first.')
  function heading(depth: number, title: string, anchor?: string) {
    if (!title || depth > stack.length + 1 || (depth === 1 && sections.length))
      throw new KnownError('Use one title and consecutive heading levels in SPEC.mdx.')
    const slug =
      title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '') || 'section'
    // A renamed heading may link to its original fragment so old links and reviews still resolve.
    if (anchor !== undefined && (!/^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(anchor) || ids.has(anchor)))
      throw new KnownError('Use a unique section anchor in ' + title)
    let id = anchor ?? slug
    for (let i = 2; ids.has(id); i++) id = slug + '-' + i
    ids.add(id)
    const section: Section = { id, title, blocks: [], children: [] }
    stack.length = depth - 1
    stack.at(-1)?.children.push(section)
    sections.push(section)
    stack.push(section)
    return section
  }
  if (!Object.hasOwn(files, 'SPEC.mdx')) heading(1, basename(root))
  else {
    const ast = unified().use(remarkParse).use(remarkMdx).parse(files['SPEC.mdx']) as Node
    for (let n of ast.children || []) {
      if (n.type === 'heading') {
        content(n)
        const link = n.children?.length === 1 && n.children[0].type === 'link' ? n.children[0].url : undefined
        heading(n.depth!, plain(n).trim(), link?.startsWith('#') ? link.slice(1) : undefined)
        continue
      }
      const current = stack.at(-1)
      if (!current) throw new KnownError('Start SPEC.mdx with a # title.')
      if (n.type === 'paragraph' && n.children?.length === 1 && n.children[0].type === 'mdxJsxTextElement')
        n = n.children[0]
      if (!['mdxJsxFlowElement', 'mdxJsxTextElement'].includes(n.type)) {
        current.blocks.push({ kind: n.type, html: markdown(n) })
        continue
      }
      const a: Files = Object.create(null)
      const allowed: Record<string, string[]> = {
        Trace: ['start', 'step', 'grid', 'inputs', 'columns', 'expect'],
        Tests: ['file', 'name'],
        Decisions: ['src'],
        Why: [],
        How: [],
        Code: ['src'],
        Question: [],
      }
      if (!n.name || !Object.hasOwn(allowed, n.name)) throw new KnownError('Unknown block ' + n.name)
      for (const attr of n.attributes || []) {
        if (
          attr.type !== 'mdxJsxAttribute' ||
          typeof attr.value !== 'string' ||
          !allowed[n.name].includes(attr.name) ||
          attr.name in a
        )
          throw new KnownError('Use unique quoted attributes on ' + n.name)
        a[attr.name] = attr.value
      }
      if (n.children?.length && ['Tests', 'Decisions', 'Code'].includes(n.name))
        throw new KnownError('Use a self-closing ' + n.name + ' block.')
      switch (n.name) {
        case 'Why':
        case 'How':
          if (!n.children?.length) throw new KnownError('Add text inside ' + n.name)
          current.blocks.push({
            kind: n.name.toLowerCase(),
            html: n.type === 'mdxJsxTextElement' ? '<p>' + content(n) + '</p>' : content(n),
          })
          break
        case 'Code':
          current.blocks.push(extractCode(a.src, files))
          break
        case 'Trace':
          current.blocks.push(trace(a, content(n), files, run))
          break
        case 'Question':
          current.blocks.push({ kind: 'question', html: content(n) })
          break
        case 'Tests':
          if (!a.file || !/\.[cm]?[tj]sx?$/.test(a.file)) throw new KnownError('Name a test file in Tests.')
          current.blocks.push({ kind: 'tests', file: a.file, name: a.name })
          break
        case 'Decisions':
          if (used.has(a.src)) throw new KnownError('Duplicate decision file ' + a.src)
          used.add(a.src)
          current.blocks.push(decisions(a.src, files, run))
      }
    }
  }
  if (!sections.length) throw new KnownError('Start SPEC.mdx with a # title.')
  for (const path of sidecars) if (!used.has(path)) heading(2, path).blocks.push(decisions(path, files, run))
  for (const s of sections) attach(s, files, includeSource)
  const blocks = sections.flatMap((s) => s.blocks)
  await checkTests(
    root,
    blocks.filter((b) => b.kind === 'tests'),
    files,
    run,
  )
  for (const b of blocks) b.tier = layer(b)
  const counts = { pass: 0, fail: 0, unknown: 0, idle: 0 }
  for (const b of blocks) for (const t of b.checks || []) counts[t.status]++
  return { root: sections[0], sources, counts, run }
}

// The references already exist in the executable examples. Resolve names
// against the local source tree without loading a project module.
function binding(files: Files, id: string, includeSource: boolean) {
  const [file, name] = id.split('#')
  if (!files[file] || !name) return { id }
  const ast = ts.createSourceFile(file, files[file], ts.ScriptTarget.Latest, true)
  const matches = ast.statements.filter(
    (s) =>
      (ts.isFunctionDeclaration(s) && s.body && s.name?.text === name) ||
      (ts.isVariableStatement(s) &&
        s.declarationList.declarations.length === 1 &&
        s.declarationList.declarations[0].name.getText(ast) === name),
  )
  if (matches.length !== 1) return { id }
  const n = matches[0]
  const line = ast.getLineAndCharacterOfPosition(n.getStart(ast)).line + 1
  const params = ts.isFunctionDeclaration(n) ? n.parameters.map((p) => p.name.getText(ast)) : undefined
  const code = n.getText(ast)
  return {
    id,
    line,
    params,
    digest: createHash('sha256').update(code).digest('hex'),
    code: includeSource && code.length < 8000 ? code : undefined,
  }
}

function attach(s: Section, files: Files, includeSource: boolean) {
  const refs = new Set<string>()
  for (const b of s.blocks) {
    if (b.kind === 'trace') {
      refs.add(b.start!)
      refs.add(b.step!)
    }
    if (b.kind === 'decisions')
      for (const c of b.checks || []) {
        const call = fromEntry(c.entry!).cases[0]
        c.call = { id: call.id, args: call.args }
        refs.add(call.id)
      }
  }
  const existing = new Set(s.blocks.filter((b) => b.kind === 'excerpt').map((b) => b.file))
  const bindings = [...refs].filter((id) => !existing.has(id)).map((id) => binding(files, id, includeSource))
  if (bindings.length) s.bindings = bindings
}
type Tier = 'what' | 'why' | 'how'
type Kind = 'text' | 'rule' | 'code' | 'check' | 'result' | 'links'
type Change = {
  id: string
  title: string
  tier: Tier
  action: 'added' | 'updated' | 'removed'
  kinds?: Kind[]
}
type Edition = { at: string; changes: Change[] }
type Previous = { root: Section; history?: Edition[] }
function extractCode(src: string, files: Files): Block {
  const [file, id, ...rest] = src?.split('#') || []
  const text = files[file]
  if (!text || !id || rest.length || !/\.[cm]?[tj]sx?$/.test(file))
    throw new KnownError('Use Code src="file.ts#name" or a line range.')
  const span = /^L(\d+)-L(\d+)$/.exec(id)
  const lines = text.split(/\r?\n/)
  let code: string
  if (span) {
    const first = Number(span[1]),
      last = Number(span[2])
    if (first < 1 || last < first || last > lines.length || last - first >= 120)
      throw new KnownError('Invalid source span ' + src)
    code = lines.slice(first - 1, last).join('\n')
  } else {
    const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
    const matches = ast.statements.filter(
      (s) =>
        (ts.isFunctionDeclaration(s) && s.name?.text === id && s.body) ||
        (ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => d.name.getText(ast) === id)),
    )
    if (matches.length !== 1) throw new KnownError('Expected one named declaration at ' + src)
    code = matches[0].getText(ast)
  }
  return { kind: 'excerpt', file: src, html: '<pre class="ts"><code>' + esc(code) + '</code></pre>' }
}
function layer(b: Block): Tier {
  if (b.kind === 'why') return 'why'
  if (b.kind === 'code' && b.html?.startsWith('<pre class="sh">')) return 'what'
  return ['how', 'excerpt', 'tests', 'code'].includes(b.kind) ? 'how' : 'what'
}

// Compare recorded calls separately from their prose. A wording edit may
// change intent, so a reader can flag it for review without invalidating
// every dependent detail simply because the wording changed.
function parts(root: Section) {
  const records = new Map<
    string,
    { id: string; title: string; tier: Tier; values: Partial<Record<Kind, string>> }
  >()
  function visit(s: Section, parent: string) {
    for (const tier of ['what', 'why', 'how'] as const) {
      const fields: Partial<Record<Kind, unknown[]>> = {}
      function add(k: Kind, v: unknown) {
        ;(fields[k] ??= []).push(v)
      }
      if (tier === 'what') add('text', [s.title, parent])
      for (const b of s.blocks.filter((b) => layer(b) === tier)) {
        if (b.kind === 'tests') add('check', [b.file, b.name])
        else if (b.kind === 'excerpt') {
          add('links', b.file)
          add('code', [b.file, b.html])
        } else if (b.kind === 'decisions')
          for (const c of b.checks || []) {
            const { rule, why, ...definition } = c.entry!
            add('text', [rule, why])
            add('rule', definition)
          }
        else {
          if (b.kind === 'trace') {
            add('rule', [b.start, b.step, b.inputs, b.expect])
            add('text', [b.grid, b.columns])
          }
          add('text', [b.kind, b.html])
        }
        for (const c of b.checks || [])
          if (c.status !== 'idle') add('result', [c.status, c.got, b.kind === 'tests' ? c.name : undefined])
        if (b.frames) add('result', b.frames)
      }
      if (tier === 'how')
        for (const ref of s.bindings || []) {
          add('links', ref.id + ' (derived)')
          add('code', [ref.id + ' (derived)', ref.digest])
        }
      if (Object.keys(fields).length) {
        const values = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, JSON.stringify(v)]))
        records.set(s.id + '/' + tier, { id: s.id, title: s.title, tier, values })
      }
    }
    s.children.forEach((c) => visit(c, s.id))
  }
  visit(root, '')
  return records
}
export function editions(root: Section, at: string, previous?: Previous, firstAt = at) {
  const history: Edition[] = previous?.history?.slice() || []
  if (previous && !history.length) history.push(...editions(previous.root, firstAt))
  const old: ReturnType<typeof parts> = previous ? parts(previous.root) : new Map()
  const current = parts(root),
    changes: Change[] = []
  for (const key of new Set([...old.keys(), ...current.keys()])) {
    const a = old.get(key),
      b = current.get(key)
    const kinds = (['text', 'rule', 'code', 'check', 'result', 'links'] as const).filter((k) => {
      if (k === 'result' && (!a?.values.result || !b?.values.result)) return false
      if (k === 'code' && a?.values.links !== b?.values.links) {
        const prior = new Map<string, string>(JSON.parse(a?.values.code || '[]'))
        const selected: [string, string][] = JSON.parse(b?.values.code || '[]')
        return selected.some(([id, value]) => prior.has(id) && prior.get(id) !== value)
      }
      return a?.values[k] !== b?.values[k]
    })
    if (!kinds.length) continue
    const { id, title, tier } = (b || a)!
    changes.push({ id, title, tier, kinds, action: a ? (b ? 'updated' : 'removed') : 'added' })
  }
  if (changes.length) history.push({ at, changes })
  return history
}
export async function buildBook(root: string, output: string, run = false, includeSource = false) {
  root = resolve(root)
  const dir = resolve(root, output)
  if (dir === root) throw new KnownError('Choose a separate output folder.')
  if (existsSync(dir) && readdirSync(dir).length && !existsSync(join(dir, 'jibe-book.json')))
    throw new KnownError('Choose an empty folder or an existing jibe book.')
  const next = await compileBook(root, readTree(root, dir), run, includeSource)
  const manifest = join(dir, 'jibe-book.json')
  const prior = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : undefined
  const now = new Date().toISOString()
  const history = editions(next.root, now, prior, prior ? statSync(manifest).mtime.toISOString() : now)
  const revision = createHash('sha256')
    .update(JSON.stringify([...parts(next.root)], (key, value) => (key === 'result' ? undefined : value)))
    .digest('hex')
  const book = { ...next, history, revision }
  const serialized = JSON.stringify(book).replaceAll('<', '\\u003c')
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    esc(book.root.title) +
    '</title><link rel="stylesheet" href="./book.css"></head><body><div id="reader"></div><script type="application/json" id="data">' +
    serialized +
    '</script><script defer src="./book.js"></script></body></html>'
  mkdirSync(join(dir, 'fonts'), { recursive: true })
  // Keep the default output out of Git, or the next comparison would read the
  // book as a change to the project.
  const own = join(root, '.jibe')
  if (dir.startsWith(own + sep) && !existsSync(join(own, '.gitignore')))
    writeFileSync(join(own, '.gitignore'), '*\n')
  for (const asset of ['book.js', 'book.css'])
    writeFileSync(join(dir, asset), readFileSync(new URL('../reader/' + asset, import.meta.url)))
  for (const src of ['site', 'reader']) {
    const base = join(import.meta.dirname, '..', src, 'fonts')
    for (const file of readdirSync(base))
      writeFileSync(join(dir, 'fonts', file), readFileSync(join(base, file)))
  }
  writeFileSync(join(dir, 'jibe-book.json'), serialized + '\n')
  writeFileSync(join(dir, 'index.html'), html)
  const { pass, fail, unknown, idle } = book.counts
  return {
    output: join(dir, 'index.html'),
    counts: book.counts,
    exit: fail ? 1 : unknown ? 3 : 0,
    message:
      output +
      '/index.html · ' +
      (pass + fail + unknown + idle === 0
        ? 'No checks'
        : run
          ? pass + ' passed · ' + fail + ' failed · ' + unknown + ' unknown'
          : idle + ' not run · add --run in a trusted checkout'),
  }
}
