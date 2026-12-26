import { join, relative } from 'node:path'
import type { Target } from './model.ts'

const listed = (names: string[]) => {
  const shown = names.slice(0, 3)
  if (names.length > 3) shown.push(names.length - 3 + ' more')
  return new Intl.ListFormat('en').format(shown)
}

// A place for a probe outside the checkout, where it won't count as a change.
export const probePath = (cwd: string, root: string) => join(relative(cwd, root), '..', 'probe.ts')

// A person can call what jibe diff can't, so write the first version of that probe.
export function probeHint(targets: Target[], ref: string, cwd: string, root: string) {
  const open = targets.filter((t) => t.status === 'unknown')
  if (!open.length) return []
  const target = open.find((t) => t.samples.length) ?? open[0]
  const args = target.samples[0]?.args.map((a) => JSON.stringify(a)).join(', ')
  const path = relative(cwd, join(root, target.file))
  const probe = probePath(cwd, root)
  const call = target.name + '(' + (args === undefined || args.length > 200 ? '/* your values */' : args) + ')'
  return [
    "jibe diff couldn't compare " +
      listed(open.map((t) => t.name)) +
      '. To compare one yourself, save a probe such as this in ' +
      probe +
      ':',
    '  import { ' + target.name + " } from '" + (path.startsWith('.') ? path : './' + path) + "'",
    '  console.log(await ' + call + ')',
    'Then run jibe try ' + ref + ' ' + probe,
  ]
}
