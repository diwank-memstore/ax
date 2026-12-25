export const options = {
  build: { type: 'boolean' },
  'include-source': { type: 'boolean' },
  ai: { type: 'boolean' },
  mdx: { type: 'boolean' },
  json: { type: 'boolean' },
  literal: { type: 'boolean' },
  blind: { type: 'boolean' },
  html: { type: 'string' },
  out: { type: 'string' },
  report: { type: 'string' },
  expect: { type: 'string' },
  'timeout-ms': { type: 'string' },
  goal: { type: 'string' },
  run: { type: 'boolean' },
  agent: { type: 'boolean' },
  base: { type: 'string' },
  expr: { type: 'string', multiple: true },
  want: { type: 'string', multiple: true },
  throws: { type: 'string' },
  reject: { type: 'string', multiple: true },
  why: { type: 'string' },
  scope: { type: 'string' },
  property: { type: 'string' },
  status: { type: 'string' },
  witness: { type: 'string' },
  'witness-want': { type: 'string' },
  free: { type: 'string' },
  within: { type: 'string' },
  keep: { type: 'string' },
  by: { type: 'string' },
  source: { type: 'string' },
  help: { type: 'boolean' },
} as const
type Option = keyof typeof options

const report: Option[] = ['json', 'out']
// What each command reads. The empty name is ax on its own. Parsing accepts
// every option for every command, so anything missing here would do nothing.
export const uses: Record<string, readonly string[]> = {
  '': ['run', 'base', ...report],
  view: ['build', 'run', 'include-source', ...report],
  diff: ['blind', 'literal', 'html', ...report],
  holes: ['blind', 'literal', 'html', ...report],
  report: ['html'],
  bootstrap: ['report', 'out'],
  try: ['expect', ...report],
  test: ['expect', 'timeout-ms', ...report],
  slim: ['goal', 'ai', 'html', ...report],
  review: ['goal', 'run', 'agent', ...report],
  ask: ['ai', ...report],
  answer: [
    ...(['mdx', 'ai', 'expr', 'want', 'throws', 'reject', 'why', 'scope', 'property', 'status'] satisfies Option[]),
    ...(['witness', 'witness-want', 'free', 'within', 'keep', 'by', 'source', 'report'] satisfies Option[]),
    ...report,
  ],
  verify: report,
} satisfies Record<string, readonly Option[]>

// A command that ignores an option can look like it passed. For example,
// ax diff --expect same would exit 0 on a difference.
export function misuse(cmd: string, given: string[]) {
  if (!Object.hasOwn(uses, cmd)) return
  const extra = given.find((name) => name !== 'help' && !uses[cmd].includes(name))
  if (!extra) return
  const said = (cmd ? 'ax ' + cmd : 'ax on its own') + " doesn't use --" + extra + '. '
  if (extra === 'base') return said + 'Give the revision after the command, as in ax diff main.'
  const others = Object.keys(uses).filter((name) => uses[name].includes(extra))
  const list = new Intl.ListFormat('en', { type: 'disjunction' })
  return said + 'Use it with ' + list.format(others.map((name) => (name ? 'ax ' + name : 'ax on its own'))) + '.'
}
