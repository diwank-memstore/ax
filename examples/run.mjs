import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
const pairs = JSON.parse(readFileSync(new URL('pairs.json', import.meta.url), 'utf8'))
const root = resolve(process.argv[2] || 'runs')
const dest = resolve(process.argv[3] || 'examples/results')
const jibe = resolve('bin/jibe')
mkdirSync(dest, { recursive: true })
const reports = []
for (const { name, head, base } of pairs) {
  const cwd = join(root, name)
  const out = join(dest, name + '.json')
  const cmd = (...args) => execFileSync(jibe, args, { cwd, encoding: 'utf8' })
  const d = JSON.parse(cmd('diff', 'main', '--json'))
  if (d.base !== base || d.head !== head) throw Error('Unexpected or dirty checkout ' + cwd)
  writeFileSync(out, JSON.stringify(d, null, 2) + '\n')
  reports.push(out)
  const tally = d.targets.flatMap((t) => t.samples)
  console.log(name, d.summary)
  if (name !== 'control') {
    for (const flag of ['--literal', '--blind']) {
      const check = JSON.parse(cmd('diff', 'main', '--json', flag))
      const subset = tally.filter((s) =>
        flag === '--literal' ? s.origin === 'baseline' : s.origin !== 'candidate',
      )
      const tried = check.targets.flatMap((t) => t.samples)
      if (JSON.stringify(subset) !== JSON.stringify(tried))
        throw Error('Input mode drift ' + name + ' ' + flag)
      console.log(flag, tried.length, check.summary.differences)
    }
  }
}
execFileSync(jibe, ['report', ...reports, '--html', join(dest, 'explorer.html')])
