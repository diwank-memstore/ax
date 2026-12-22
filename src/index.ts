import { production } from './paths.ts'
import ts from 'typescript'
import { type Files } from './git.ts'

type Entry = {
  id: string
  name: string
  file: string
  line: number
  body: string
  visible: boolean
  refs: string[]
  aliases: { owner: string; property: string }[]
  callable: boolean
  min: number
}
function label(file: string, name: string) {
  return file + '#' + name
}
type Fn = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression

// Host paths are virtual. No target tsconfig, plugins or dependencies are executed.
export function graph(files: Files) {
  const units = new Map<string, ts.SourceFile>()
  for (const [p, src] of Object.entries(files))
    if (production(p)) {
      const path = '/' + p
      units.set(path, ts.createSourceFile(path, src, ts.ScriptTarget.Latest, true))
    }
  const host: ts.CompilerHost = {
    getCurrentDirectory: () => '/',
    getSourceFile: (n) => units.get(n),
    fileExists: (n) => units.has(n),
    readFile: (n) => units.get(n)?.text,
    getDefaultLibFileName: () => '/lib.d.ts',
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: (n) => n,
    writeFile() {},
    getNewLine: () => '\n',
  }
  const program = ts.createProgram(
    [...units.keys()],
    {
      allowImportingTsExtensions: true,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      noLib: true,
      types: [],
      noEmit: true,
    },
    host,
  )
  const checker = program.getTypeChecker()
  const names = new Map<ts.Symbol, string>()
  const nodes = new Map<string, ts.Node>()
  const entries = new Map<string, Entry>()
  const reverse = new Map<string, Set<string>>()
  for (const [path, unit] of units) {
    const file = path.slice(1)
    for (const stmt of unit.statements) {
      function add(name: ts.Identifier, body: ts.Node, fn?: Fn) {
        const sym = checker.getSymbolAtLocation(name)
        if (!sym) return
        const id = label(file, name.text)
        const flags = ts.getCombinedModifierFlags(stmt as ts.DeclarationStatement)
        const visible =
          !!(flags & ts.ModifierFlags.Export) &&
          !(flags & ts.ModifierFlags.Default) &&
          !/(^|\/)_?internal(s)?\//i.test(file)
        const min =
          fn?.parameters.filter(
            (p) =>
              !p.questionToken && !p.initializer && !p.dotDotDotToken && p.name.getText() !== 'this',
          ).length ?? 0
        names.set(sym, id)
        nodes.set(id, body)
        entries.set(id, {
          id,
          file,
          name: name.text,
          visible,
          line: unit.getLineAndCharacterOfPosition(name.getStart()).line + 1,
          body: body.getText(),
          refs: [],
          aliases: [],
          callable: !!fn,
          min,
        })
      }
      if (ts.isFunctionDeclaration(stmt) && stmt.body && stmt.name) add(stmt.name, stmt, stmt)
      if (ts.isVariableStatement(stmt))
        for (const decl of stmt.declarationList.declarations) {
          const val = decl.initializer
          if (ts.isIdentifier(decl.name) && val)
            add(
              decl.name,
              decl,
              ts.isFunctionExpression(val) || ts.isArrowFunction(val) ? val : undefined,
            )
        }
    }
  }
  for (const [id, node] of nodes) {
    const owner = entries.get(id)!
    const refs = new Set<string>()
    const visit = (n: ts.Node) => {
      if (ts.isTypeNode(n)) return
      if (ts.isIdentifier(n)) {
        let sym = checker.getSymbolAtLocation(n)
        if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym)
        const dep = sym && names.get(sym)
        if (dep && dep !== id) {
          // A table of function aliases is not itself a call. Following it
          // as one edge from every member produces spurious dependencies.
          const property = ts.isPropertyAssignment(n.parent) && n.parent.initializer === n
          if (!property || !entries.get(dep)!.callable) refs.add(dep)
          if (
            ts.isPropertyAssignment(n.parent) &&
            n.parent.initializer === n &&
            ts.isIdentifier(n.parent.name)
          ) {
            entries.get(dep)!.aliases.push({ owner: owner.name, property: n.parent.name.text })
          }
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(node)
    owner.refs = [...refs]
    for (const dep of refs) {
      if (!reverse.has(dep)) reverse.set(dep, new Set())
      reverse.get(dep)!.add(id)
    }
  }
  return { entries, reverse }
}
export function affected(base: Files, head: Files, source: string[]) {
  const left = graph(base),
    right = graph(head)
  const all = new Set([...left.entries.keys(), ...right.entries.keys()])
  const exports = new Map<string, Set<string>>()
  for (const g of [left, right])
    for (const e of g.entries.values()) {
      if (!e.visible || !e.callable) continue
      if (!exports.has(e.name)) exports.set(e.name, new Set())
      exports.get(e.name)!.add(e.file)
    }
  const ambiguous = new Set([...exports].filter(([, files]) => files.size > 1).map(([name]) => name))
  const seeds = [...all].filter((id) => {
    const x = left.entries.get(id),
      y = right.entries.get(id)
    return source.includes((x || y)!.file) && x?.body !== y?.body
  })
  // Breadth first. A candidate needs a visible top-level callable export.
  const queue = seeds.map((seed) => [seed])
  const seen = new Set<string>()
  const targets: { entry: Entry; path: string[]; both: boolean; added: boolean }[] = []
  for (const path of queue) {
    const id = path[0]
    if (seen.has(id)) continue
    seen.add(id)
    const old = left.entries.get(id),
      current = right.entries.get(id)
    const entry = current || old!
    const pub = (e?: Entry) => e?.visible && e.callable
    if (pub(current) || pub(old))
      targets.push({ entry, path, both: !!(pub(current) && pub(old)), added: !!pub(current) })
    if (path.length < 4)
      for (const g of [left, right])
        for (const next of g.reverse.get(id) || []) {
          if (!seen.has(next)) queue.push([next, ...path])
        }
  }
  const covered = new Set(seeds.map((id) => (left.entries.get(id) || right.entries.get(id))!.file))
  return {
    targets: targets.sort(
      (a, b) => a.path.length - b.path.length || a.entry.id.localeCompare(b.entry.id),
    ),
    ambiguous,
    unresolved: source.filter((f) => !covered.has(f)),
    seeds,
  }
}
