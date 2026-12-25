import { commands } from './commands.ts'
import { program } from './errors.ts'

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
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean' },
} as const

// What each command reads. The empty name is jibe on its own. Parsing accepts
// every option for every command, so anything missing here would do nothing.
export const uses: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries(commands).map(([cmd, { options }]) => [
    cmd,
    options.map(([flag]) => flag.slice(2).split(' ')[0]),
  ]),
)

// A command that ignores an option can look like it passed. For example,
// jibe diff --expect same would exit 0 on a difference.
export function misuse(cmd: string, given: string[]) {
  if (!Object.hasOwn(uses, cmd)) return
  const extra = given.find((name) => name !== 'help' && !uses[cmd].includes(name))
  if (!extra) return
  const called = (name: string) => program + (name ? ' ' + name : ' on its own')
  const said = called(cmd) + " doesn't use --" + extra + '. '
  if (extra === 'base')
    return said + 'Give the revision after the command, as in ' + called('diff') + ' main.'
  const others = Object.keys(uses).filter((name) => uses[name].includes(extra))
  const list = new Intl.ListFormat('en', { type: 'disjunction' })
  return said + 'Use it with ' + list.format(others.map(called)) + '.'
}
