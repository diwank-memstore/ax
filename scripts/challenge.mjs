import { run } from 'node:test'
import { cpSync, readFileSync, writeFileSync, rmSync, mkdtempSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { verify } from '../src/spec.ts'
import { faults } from './faults.mjs'
import { snapshot } from '../src/git.ts'
import { nearestTests } from '../src/navigation.ts'
const root = process.cwd()
const base = await verify(root)
if (!base.ok) throw Error('Resolve failures in the clean implementation first.')
const output = []
// ax review must run the test that catches each fault, whatever a model picks.
const tree = snapshot(root, 'HEAD')
mkdirSync('.ax', { recursive: true })
const dir = mkdtempSync(join(root, '.ax', 'challenge-'))
try {
  for (const file of ['src', 'test', 'package.json']) cpSync(file, join(dir, file), { recursive: true })
  for (const { id, file, title } of base.results) {
    const [relative, old, change, label] = faults[id]
    const path = join(dir, 'src', relative)
    const source = readFileSync(path, 'utf8')
    if (source.split(old).length !== 2) throw Error('Ambiguous fault site for ' + id)
    writeFileSync(
      path,
      source.replace(old, () => change),
    )
    let result = 'inconclusive'
    try {
      for await (const e of run({ files: [join(dir, file)], concurrency: 1 })) {
        if (e.data?.name !== title) continue
        if (e.type === 'test:pass' && !e.data.skip && !e.data.todo) result = 'survived'
        if (e.type === 'test:fail' && e.data.details?.error?.cause?.code === 'ERR_ASSERTION')
          result = 'caught'
      }
    } finally {
      writeFileSync(path, source)
    }
    const required = nearestTests(tree, ['src/' + relative]).why.has(file)
    output.push({ id, label, result, required })
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
const caught = output.filter((r) => r.result === 'caught').length
const required = output.filter((r) => r.required).length
const summary = { linked: base.passing, caught, required, total: base.total, output }
console.log(JSON.stringify(summary, null, 2))
if (caught !== base.total || required !== base.total) process.exitCode = 1
