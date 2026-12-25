import { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

export const cli = join(import.meta.dirname, '../src/cli.ts')
// Fixed names and dates keep commit IDs the same in every run.
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: 'AX test',
  GIT_AUTHOR_EMAIL: 'jibe@example.invalid',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_NAME: 'AX test',
  GIT_COMMITTER_EMAIL: 'jibe@example.invalid',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
}
export const price = (add: number) => `export const price = (n: number) => n + ${add}\n`
export const label = (end: string) => `export const label = (s: string) => s + '${end}'\n`
export const shop = {
  'package.json': '{"type":"module"}\n',
  'README.md': 'Prices\n',
  'src/price.ts': price(1),
  'src/label.ts': label('.'),
  'test/shop.test.ts': `import test from 'node:test'
import { price } from '../src/price.ts'
import { label } from '../src/label.ts'
test('runs', () => { price(1); label('a') })
`,
}
export type Result = { code: number | null; out: string; err: string }

export function repo(t: TestContext, files: Record<string, string>) {
  const parent = mkdtempSync(join(tmpdir(), 'jibe-cli-'))
  t.after(() => rmSync(parent, { recursive: true, force: true }))
  // jibe prints the folder name, so keep it the same in every run.
  const cwd = join(parent, 'shop')
  mkdirSync(cwd)
  const git = (...args: string[]) => {
    const r = spawnSync('git', ['-c', 'commit.gpgSign=false', ...args], { cwd, env, encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    return r.stdout.trim()
  }
  const put = (name: string, text: string) => {
    mkdirSync(dirname(join(cwd, name)), { recursive: true })
    writeFileSync(join(cwd, name), text)
  }
  const commit = (changes: Record<string, string>, message = 'step') => {
    for (const [name, text] of Object.entries(changes)) put(name, text)
    git('add', '-A')
    git('commit', '-qm', message)
    return git('rev-parse', 'HEAD')
  }
  const jibe = (args: string[], input = '', at = cwd) =>
    new Promise<Result>((done) => {
      const child = execFile(process.execPath, [cli, ...args], { cwd: at, env }, (_, out, err) =>
        done({ code: child.exitCode, out, err }),
      )
      child.stdin!.on('error', () => {}) // Most commands never read it.
      child.stdin!.end(input)
    })
  git('init', '-qb', 'main')
  commit(files)
  return { cwd, git, put, commit, jibe }
}
