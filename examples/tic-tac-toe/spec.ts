import type { Mark, Result } from './rules.ts'

export type Policy = (opener: Mark, result: Result) => Mark
const marks: Mark[] = ['X', 'O']
const results: Result[] = ['X', 'O', 'draw']
export const cases = marks.flatMap((a) => results.map((b) => [a, b] as const))

export function examples(policy: Policy) {
  return cases
    .map(([a, b]) => "nextStarter('" + a + "', '" + b + "') // => " + policy(a, b))
    .join('\n')
}

// This small language has six possible inputs. Read declarations as data.
// No code from a Markdown file ever executes.
export function readSpec(text: string): Policy {
  const block = text.match(/^```ts\r?\n([\s\S]*?)^```\s*$/m)?.[1]
  if (!block) throw Error('Missing the rematch examples.')
  const table = new Map<string, Mark>()
  for (const line of block.trim().split(/\r?\n/)) {
    const match = /^nextStarter\('([XO])', '(X|O|draw)'\) \/\/ => ([XO])$/.exec(line.trim())
    if (!match) throw Error('Invalid rematch example. Check the format in test/RULES.md.')
    const [, a, b, y] = match
    if (table.has(a + b)) throw Error('Duplicate rematch case for ' + a + ' and ' + b)
    table.set(a + b, y as Mark)
  }
  if (table.size !== cases.length) throw Error('Expected all six rematch cases.')
  return (a, b) => table.get(a + b)!
}
