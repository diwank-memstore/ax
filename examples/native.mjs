// Cross-check the four trusted upstream pairs with native Node TypeScript.
// This invokes their modules directly. Do not use it on untrusted programs.
import { readFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const root = resolve(process.argv[2] || 'runs')
const pairs = JSON.parse(readFileSync(new URL('pairs.json', import.meta.url), 'utf8'))
function fmt(v) {
  if (Array.isArray(v)) return '[' + v.map(fmt).join(', ') + ']'
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .map((k) => JSON.stringify(k) + ': ' + fmt(v[k]))
        .join(', ') +
      '}'
    )
  return typeof v === 'string' ? JSON.stringify(v) : Object.is(v, -0) ? '-0' : String(v)
}
mkdirSync('.jibe', { recursive: true })
let total = 0
for (const { name, base, head } of pairs) {
  const report = JSON.parse(readFileSync('examples/results/' + name + '.json', 'utf8'))
  assert.equal(report.head, head)
  assert.equal(report.base, base)
  for (const [side, sha] of [
    ['before', base],
    ['after', head],
  ]) {
    const dir = mkdtempSync(resolve('.jibe/native-'))
    try {
      const archive = execFileSync(
        'git',
        ['archive', sha, '--', 'package.json', ...new Set(report.source.map((p) => p.split('/')[0]))],
        { cwd: join(root, name), maxBuffer: 40_000_000 },
      )
      execFileSync('tar', ['-x', '-C', dir], { input: archive })
      let count = 0
      for (const t of report.targets) {
        if (!t.samples.some((p) => p.result !== 'inconclusive')) continue
        const api = (await import(pathToFileURL(join(dir, t.file))))[t.name]
        for (const p of t.samples)
          if (p.result !== 'inconclusive') {
            const args = structuredClone(p.args)
            let actual
            try {
              actual = fmt(api(...args))
            } catch (e) {
              actual = 'throws ' + e.name + '(' + JSON.stringify(e.message) + ')'
            }
            if (fmt(args) !== fmt(p.args)) actual += ' · args → ' + fmt(args)
            assert.equal(actual, p[side], name + ' ' + side + ' ' + t.id + ' ' + JSON.stringify(p.args))
            count++
          }
      }
      console.log(name, side, count, 'observations matched')
      total += count
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}
console.log(total, 'observations matched')
