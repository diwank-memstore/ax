import { testPath } from './paths.ts'
import type ts from 'typescript'
import { typescript } from './compiler.ts'

type Seed = {
  args: unknown[]
  file: string
  line: number
  receiver?: string
  imported?: string
  namespace?: boolean
  kind: 'test' | 'example' | 'usage'
}
type Json = undefined | string | number | boolean | null | Json[] | { [k: string]: Json }
type Scope = Map<string, Json | undefined>

// undefined means "cannot represent this expression faithfully in JSON".
// Never execute a fixture, a callback, or a documentation example.
function literal(e: ts.Expression, env: Scope, depth = 0): Json | undefined {
  const ts = typescript()
  if (depth > 20) return
  const child = (x: ts.Expression) => literal(x, env, depth + 1)
  if (
    ts.isAsExpression(e) ||
    ts.isSatisfiesExpression(e) ||
    ts.isNonNullExpression(e) ||
    ts.isParenthesizedExpression(e) ||
    ts.isTypeAssertionExpression(e)
  )
    return child(e.expression)
  if (ts.isIdentifier(e)) return env.get(e.text)
  if (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) {
    const obj = child(e.expression)
    const key = ts.isPropertyAccessExpression(e) ? e.name.text : child(e.argumentExpression)
    if (
      obj &&
      typeof obj === 'object' &&
      (typeof key === 'string' || typeof key === 'number') &&
      Object.hasOwn(obj, key)
    ) {
      if (Array.isArray(obj)) return key === 'length' ? obj.length : obj[Number(key)]
      return obj[key]
    }
  }
  if (ts.isStringLiteralLike(e)) return e.text
  if (ts.isNumericLiteral(e)) return Number.isFinite(Number(e.text)) ? Number(e.text) : undefined
  if (e.kind === ts.SyntaxKind.NullKeyword) return null
  if (e.kind === ts.SyntaxKind.TrueKeyword || e.kind === ts.SyntaxKind.FalseKeyword)
    return e.kind === ts.SyntaxKind.TrueKeyword
  if (
    ts.isPrefixUnaryExpression(e) &&
    e.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(e.operand)
  ) {
    const n = -Number(e.operand.text)
    if (Number.isFinite(n) && n !== 0) return n
  }
  if (ts.isArrayLiteralExpression(e)) return sequence(e.elements, env, depth + 1)
  if (ts.isObjectLiteralExpression(e) && e.properties.length <= 128) {
    const props: Record<string, Json> = {}
    for (const p of e.properties) {
      if (!ts.isPropertyAssignment(p) && !ts.isShorthandPropertyAssignment(p)) return
      if (
        !ts.isIdentifier(p.name) &&
        !ts.isStringLiteralLike(p.name) &&
        !ts.isNumericLiteral(p.name)
      )
        return
      if (p.name.text === '__proto__') return
      const value = ts.isPropertyAssignment(p) ? child(p.initializer) : env.get(p.name.text)
      props[p.name.text] = value
    }
    return props
  }
}

// Keep unsupported cells in a table as holes. A valid sibling row can
// still contribute a seed, but never serialize a partial argument.
function sequence(items: readonly ts.Expression[], env: Scope, depth = 0) {
  const ts = typescript()
  const out: Json[] = []
  for (const x of items) {
    if (ts.isSpreadElement(x)) {
      const xs = literal(x.expression, env, depth)
      if (!Array.isArray(xs)) return
      out.push(...xs)
    } else out.push(literal(x, env, depth))
    if (out.length > 512) return
  }
  return out
}
function complete(args: Json[]) {
  let budget = 4096
  function ok(v: Json, depth = 0): boolean {
    if (v === undefined || --budget < 0 || depth > 22) return false
    if (typeof v === 'string') budget -= v.length
    if (v && typeof v === 'object') return Object.values(v).every((x) => ok(x, depth + 1))
    return budget >= 0
  }
  return ok(args)
}

function bind(name: ts.BindingName, value: Json | undefined, env: Scope) {
  const ts = typescript()
  if (ts.isIdentifier(name)) {
    env.set(name.text, value)
    return
  }
  name.elements.forEach((el, i) => {
    if (!ts.isBindingElement(el)) return
    const key = el.propertyName ?? el.name
    const v = ts.isArrayBindingPattern(name)
      ? Array.isArray(value)
        ? value[i]
        : undefined
      : value &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          (ts.isIdentifier(key) || ts.isStringLiteralLike(key)) &&
          Object.hasOwn(value, key.text)
        ? value[key.text]
        : undefined
    bind(el.name, el.dotDotDotToken ? undefined : v, env)
  })
}

export function mine(files: Record<string, string>, names: string[]): Record<string, Seed[]> {
  const ts = typescript()
  const result = Object.fromEntries(names.map((n) => [n, [] as Seed[]]))
  const wanted = new Set(names)
  const relevant = (body: string) => names.some((n) => body.includes(n))
  function scan(file: string, body: string, kind: Seed['kind'], firstLine = 1) {
    if (!relevant(body)) return
    const src = ts.createSourceFile(
      kind === 'example' ? 'sample.ts' : file,
      body,
      ts.ScriptTarget.Latest,
      true,
    )
    const aliases = new Map<string, string>()
    const imports = new Map<string, string>()
    const namespaces = new Map<string, string>()
    let rowsLeft = 2048
    for (const node of src.statements) {
      if (!ts.isImportDeclaration(node)) continue
      const named = node.importClause?.namedBindings
      if (
        named &&
        ts.isNamespaceImport(named) &&
        !node.importClause?.isTypeOnly &&
        ts.isStringLiteralLike(node.moduleSpecifier)
      )
        namespaces.set(named.name.text, node.moduleSpecifier.text)
      if (named && ts.isNamedImports(named))
        for (const item of named.elements) {
          aliases.set(item.name.text, item.propertyName?.text ?? item.name.text)
          if (ts.isStringLiteralLike(node.moduleSpecifier))
            imports.set(item.name.text, node.moduleSpecifier.text)
        }
    }
    function visit(node: ts.Node, env: Scope) {
      if (ts.isTypeNode(node)) return
      if (ts.isBlock(node) || ts.isSourceFile(node)) env = new Map(env)
      if (ts.isFunctionLike(node)) {
        env = new Map(env)
        for (const p of node.parameters) bind(p.name, undefined, env)
      }
      if (ts.isVariableDeclaration(node)) {
        const v =
          node.initializer &&
          ts.isVariableDeclarationList(node.parent) &&
          node.parent.flags & ts.NodeFlags.Const
            ? literal(node.initializer, env)
            : undefined
        bind(node.name, v, env)
      }
      if (ts.isForOfStatement(node) && ts.isVariableDeclarationList(node.initializer)) {
        const table = literal(node.expression, env)
        const decl = node.initializer.declarations[0]
        if (decl && Array.isArray(table)) {
          for (const row of table) {
            if (--rowsLeft < 0) break
            const block = new Map(env)
            bind(decl.name, row, block)
            visit(node.statement, block)
          }
          return
        }
      }
      if (ts.isCallExpression(node)) {
        const callee = node.expression
        // Replay literal test.each rows under their callback parameter bindings.
        if (
          ts.isCallExpression(callee) &&
          ts.isPropertyAccessExpression(callee.expression) &&
          callee.expression.name.text === 'each' &&
          callee.arguments[0] &&
          /^(?:it|test|describe)(?:\.(?:only|skip|concurrent))?$/.test(
            callee.expression.expression.getText(src),
          )
        ) {
          const callback = node.arguments.find(
            (x) => ts.isArrowFunction(x) || ts.isFunctionExpression(x),
          )
          const table = literal(callee.arguments[0], env)
          if (callback && Array.isArray(table)) {
            for (const row of table) {
              if (--rowsLeft < 0) break
              const values = Array.isArray(row) ? row : [row]
              const block = new Map(env)
              callback.parameters.forEach((p, i) =>
                bind(p.name, p.dotDotDotToken ? undefined : values[i], block),
              )
              visit(callback.body, block)
            }
            return
          }
        }
        // A namespace member is a direct export of that module. Keep ordinary
        // object receivers for the separate property-alias lookup.
        const receiver =
          ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)
            ? callee.expression.text
            : undefined
        const namespace = receiver && namespaces.get(receiver)
        const name =
          ts.isIdentifier(callee) && !env.has(callee.text)
            ? (aliases.get(callee.text) ?? callee.text)
            : ts.isPropertyAccessExpression(callee) && receiver && !(namespace && env.has(receiver))
              ? callee.name.text
              : undefined
        if (name && wanted.has(name)) {
          const args = sequence(node.arguments, env)
          if (args && complete(args)) {
            const line = firstLine + src.getLineAndCharacterOfPosition(node.getStart(src)).line
            const imported = ts.isIdentifier(callee) ? imports.get(callee.text) : namespace
            result[name]!.push({
              args,
              file,
              line,
              kind,
              ...(receiver && !namespace ? { receiver } : {}),
              ...(namespace ? { namespace: true } : {}),
              ...(imported ? { imported } : {}),
            })
          }
        }
      }
      ts.forEachChild(node, (n) => visit(n, env))
    }
    visit(src, new Map())
  }
  function fences(file: string, text: string, firstLine: number) {
    const lines = text.split(/\r?\n/)
    let start = -1
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!.trim()
      if (start < 0 && /^(?:```|~~~)(?:[cm]?[tj]sx?|javascript|typescript)?(?:\s.*)?$/i.test(line))
        start = i + 1
      else if (start >= 0 && /^(?:```|~~~)$/.test(line)) {
        scan(file, lines.slice(start, i).join('\n'), 'example', firstLine + start)
        start = -1
      }
    }
  }
  for (const file of Object.keys(files).sort()) {
    if (file.endsWith('.decisions.mdx')) continue // replay separately, never seed variations from a decision
    const body = files[file]!
    if (!relevant(body)) continue
    if (/\.mdx?$/i.test(file)) fences(file, body, 1)
    if (!/\.[cm]?[jt]sx?$/i.test(file)) continue
    const test = testPath(file)
    scan(file, body, test ? 'test' : 'usage')
    if (!body.includes('@example')) continue
    const lines = body.split(/\r?\n/)
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*(?:\/\*\*|\*)\s*@example\b/.test(lines[i]!)) continue
      const snippet = [lines[i]!.split('@example').slice(1).join('@example').split('*/')[0]]
      for (
        let j = i + 1;
        !lines[i]!.includes('*/') && j < lines.length && /^\s*\*(?!\s*[@/])/.test(lines[j]!);
        j++
      ) {
        snippet.push(lines[j]!.replace(/^\s*\* ?/, '').split('*/')[0])
      }
      const text = snippet.join('\n')
      if (/(?:```|~~~)/.test(text)) fences(file, text, i + 1)
      else scan(file, text, 'example', i + 1)
    }
  }
  return result
}
