import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join, relative, posix } from 'node:path'
import { run } from 'node:test'
import type ts from 'typescript'
import { typescript } from './compiler.ts'
import { KnownError, program } from './errors.ts'
import { progress } from './progress.ts'
import { graph } from './index.ts'
import type { Report } from './model.ts'

// Test names are candidates for review. Never treat a test's current
// outcome or the newer version of an API as an approved requirement.
const draftHeading =
  '# Candidate behaviors\n\nDraft generated from repository evidence. Review each claim before adoption.'
export function fromReport(d: Report) {
  const lines = [
    draftHeading,
    '',
    d.repo + ' · ' + d.base.slice(0, 9) + ' → ' + d.head.slice(0, 9),
    '',
    'Each section is an export to inspect. Combine related observations under a caller-facing behavior during review.',
  ]
  for (const t of d.targets) {
    lines.push('', '## `' + t.id + '`', '', t.status + ' · ' + t.samples.length + ' inputs tried')
    for (const origin of ['baseline', 'generated', 'candidate']) {
      const witness = t.samples.find((s) => s.result === 'different' && s.origin === origin)
      if (!witness) continue
      lines.push(
        '',
        'First ' + origin + ' difference from `' + witness.file + '` at line ' + witness.line + '.',
        '',
        '    ' + JSON.stringify({ args: witness.args, before: witness.before, after: witness.after }),
      )
    }
    lines.push(
      '',
      t.note ||
        (t.status === 'changed'
          ? 'Which outcome should callers be able to rely on?'
          : 'Which supported inputs remain untested?'),
    )
  }
  return lines.join('\n')
}

type Link = { file: string; title: string; anchors: string[] }
function testLinks(root: string) {
  const ts = typescript()
  const links: Link[] = []
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((p) => p.replaceAll('\\', '/'))
    .filter(
      (f) =>
        !/(^|\/)(node_modules|dist|coverage|vendor|build|\.git|\.jibe|runs)\//.test(f) &&
        /\.(test|spec)\.[cm]?[jt]sx?$/.test(f),
    )
    .sort()
  for (const file of files) {
    const sf = ts.createSourceFile(
      file,
      readFileSync(join(root, file), 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    )
    const imports = new Map<string, string>()
    for (const stmt of sf.statements) {
      if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue
      const bind = stmt.importClause?.namedBindings,
        request = stmt.moduleSpecifier.text
      if (!request.startsWith('.') || !bind || !ts.isNamedImports(bind)) continue
      const path = posix.join(posix.dirname(file), request).replace(/\.js$/, '.ts')
      for (const el of bind.elements)
        imports.set(el.name.text, path + '#' + (el.propertyName || el.name).text)
    }
    const visit = (n: ts.Node) => {
      if (
        ts.isCallExpression(n) &&
        ts.isIdentifier(n.expression) &&
        ['test', 'it'].includes(n.expression.text)
      ) {
        const title = n.arguments[0]
        if (title && ts.isStringLiteralLike(title)) {
          const anchors = new Set<string>()
          function use(x: ts.Node) {
            if (ts.isCallExpression(x) && ts.isIdentifier(x.expression)) {
              const target = imports.get(x.expression.text)
              if (target) anchors.add(target)
            }
            ts.forEachChild(x, use)
          }
          use(n)
          links.push({ file, title: title.text, anchors: [...anchors] })
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  return links
}
export function bootstrap(root: string) {
  const lines = [draftHeading]
  let last = ''
  const seen = new Set<string>()
  for (const { file, title, anchors } of testLinks(root)) {
    const group = posix.basename(file).split('.')[0]
    if (last !== group) {
      lines.push('', '## ' + group)
      last = group
    }
    const id = group + '.' + (anchors[0]?.split('#')[1] || 'unmapped')
    let key = id
    for (let i = 2; seen.has(key); i++) key = id + '-' + i
    seen.add(key)
    lines.push(
      '',
      '### `' + key + '`',
      '',
      title + '.',
      '',
      'Review whether this holds for every supported use of ' +
        (anchors[0]?.split('#')[1] || 'the operation') +
        '.',
      '',
      '- Anchor `' + (anchors[0] || 'unresolved') + '`',
      '- Check `' + file + '` · `' + title + '`',
    )
  }
  if (!seen.size)
    lines.push('', 'No literal test names found. Try jibe bootstrap --report evidence.json.')
  return lines.join('\n')
}

export function parseContracts(md: string) {
  if (!md.includes('<!-- spec:reviewed -->'))
    throw new KnownError(
      'Draft. This spec has no reviewed marker.\nWhoever reviews it can add <!-- spec:reviewed --> to it.',
    )
  const ids = new Set<string>()
  const rows = md
    .split(/^### /m)
    .slice(1)
    .map((block) => {
      const id = block.match(/^`([\w.-]+)`/m)?.[1] || ''
      const anchor = block.match(/^- Anchor `([^`\n]+)`/m)?.[1]
      const check = block.match(/^- Check `([^`\n]+)` · `([^`\n]+)`/m)
      if (
        !id ||
        !anchor ||
        !check ||
        !block
          .split('\n')
          .slice(1)
          .some((l) => l.trim() && !l.startsWith('-') && !l.startsWith('#'))
      )
        throw new KnownError(
          'The guarantee ' + (id || 'without an ID') + ' in SPEC.md needs a description, an Anchor line and a Check line.',
        )
      if (ids.has(id)) throw new KnownError('SPEC.md has more than one guarantee called ' + id + '.')
      ids.add(id)
      return { id, anchor, file: check[1], title: check[2] }
    })
  if (!rows.length) throw new KnownError('SPEC.md has no guarantees yet.')
  return rows
}

export async function verify(root: string) {
  if (!existsSync(join(root, 'SPEC.md')))
    throw new KnownError(
      'There is no SPEC.md in this folder, so there are no guarantees to verify.' +
        '\nGo to the folder that has one, or draft one with ' +
        program +
        ' bootstrap --out SPEC.md.',
    )
  const rows = parseContracts(readFileSync(join(root, 'SPEC.md'), 'utf8'))
  if (!existsSync(join(root, 'spec.lock')))
    throw new KnownError(
      'There is no spec.lock beside SPEC.md. List the IDs of the approved guarantees in it, one on each line.',
    )
  const approved = readFileSync(join(root, 'spec.lock'), 'utf8').trim().split(/\s+/).sort()
  if (JSON.stringify(approved) !== JSON.stringify(rows.map((r) => r.id).sort()))
    throw new KnownError(
      "The guarantees in SPEC.md don't match the IDs in spec.lock. Review what was added or removed, then update spec.lock.",
    )
  const index = testLinks(root)
  const files: Record<string, string> = Object.create(null)
  for (const row of rows) {
    const source = row.anchor.split('#')[0]
    if (source.split('/').includes('..') || source.startsWith('/'))
      throw new KnownError("The anchor '" + row.anchor + "' in SPEC.md isn't a path in this repository.")
    if (existsSync(join(root, source))) files[source] = readFileSync(join(root, source), 'utf8')
  }
  const symbols = graph(files).entries
  const evidence = new Set<string>()
  const checks = [...new Set(index.map((l) => join(root, l.file)))]
  let errors = 0
  if (checks.length)
    for await (const ev of run({ files: checks, concurrency: 1 })) {
      if ('file' in ev.data && ev.data.file)
        progress('Running linked tests · ' + relative(root, ev.data.file))
      if (ev.type === 'test:fail') errors++
      if (ev.type === 'test:pass' && !ev.data.skip && !ev.data.todo && ev.data.file)
        evidence.add(relative(root, ev.data.file).replaceAll('\\', '/') + '#' + ev.data.name)
    }
  progress()
  const results = rows.map((r) => {
    const matching = index.filter((t) => t.file === r.file && t.title === r.title)
    const issue = !symbols.has(r.anchor)
      ? 'Missing source anchor'
      : matching.length !== 1
        ? 'Check is absent or ambiguous'
        : !matching[0].anchors.includes(r.anchor)
          ? 'Check no longer calls the linked symbol'
          : !evidence.has(r.file + '#' + r.title)
            ? 'Check did not pass'
            : ''
    return { ...r, status: issue ? 'open' : 'passing', issue }
  })
  const passing = results.filter((r) => r.status === 'passing').length
  return { ok: passing === rows.length && !errors, total: rows.length, passing, errors, results }
}
