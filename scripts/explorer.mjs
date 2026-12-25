import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
const reports = ['padding', 'numeric', 'round', 'control', 'self'].map(
  (n) => 'examples/results/' + n + '.json',
)
execFileSync(resolve('bin/jibe'), ['report', ...reports, '--html', 'examples/results/explorer.html'])
