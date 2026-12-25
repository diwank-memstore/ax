import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseContracts } from '../src/spec.ts'
import { review, reviewExit } from '../src/review.ts'
import { faults } from './faults.mjs'
const root = process.cwd()
const rows = parseContracts(readFileSync(join(root, 'SPEC.md'), 'utf8'))
const dir = mkdtempSync(join(tmpdir(), 'jibe-challenge-'))

// Plant each fault in its own repository and run a complete jibe review with a
// model that is no help. The review must choose the linked test, see it pass
// before and fail after, and exit 1.
async function challenge({ id, file, title }) {
  const [relative, old, change, label] = faults[id]
  const repo = join(dir, id)
  for (const f of ['src', 'test', 'package.json', '.gitignore'])
    cpSync(join(root, f), join(repo, f), { recursive: true })
  symlinkSync(realpathSync(join(root, 'node_modules')), join(repo, 'node_modules'))
  const git = (...args) => execFileSync('git', args, { cwd: repo })
  git('init', '-q')
  git('add', 'src', 'test', 'package.json', '.gitignore')
  const author = ['-c', 'user.name=jibe', '-c', 'user.email=jibe@example.org', '-c', 'commit.gpgsign=false']
  git(...author, 'commit', '-qm', 'base')
  const path = join(repo, 'src', relative)
  const source = readFileSync(path, 'utf8')
  if (source.split(old).length !== 2) throw Error('Ambiguous fault site for ' + id)
  writeFileSync(
    path,
    source.replace(old, () => change),
  )
  const r = await review(repo, 'HEAD', 'Preserve existing behavior', true, unhelpful)
  const linked = r.evidence.test?.tests.find((t) => t.file === file && t.name === title)
  const result = linked?.result === 'regression' ? 'caught' : (linked?.result ?? 'not run')
  return { id, label, result, exit: reviewExit(r) }
}

// Stands in for the model. It finds nothing relevant, adds no tests and calls
// every regression expected.
const unhelpful = async (_, questions) => ({
  tokens: 0,
  answers: Object.fromEntries(
    questions.map((q) => {
      if (q.type === 'predicate') return [q.name, { type: q.type, probability: 0 }]
      const choice = { forecast: 'different', inputs: 'literal', tool: 'diff' }[q.name] ?? 'expected'
      return [q.name, { type: q.type, choice, confidence: 1 }]
    }),
  ),
})

const output = []
try {
  const queue = [...rows.entries()]
  const worker = async () => {
    for (let next; (next = queue.shift());) output[next[0]] = await challenge(next[1])
  }
  await Promise.all([worker(), worker(), worker()])
} finally {
  rmSync(dir, { recursive: true, force: true })
}
const caught = output.filter((r) => r.result === 'caught' && r.exit === 1).length
const summary = { caught, total: rows.length, output }
console.log(JSON.stringify(summary, null, 2))
if (caught !== rows.length) process.exitCode = 1
