import { production } from '../src/paths.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { snapshot } from '../src/git.ts'
import { affected } from '../src/index.ts'
import { analyze } from '../src/diff.ts'

test('Local edits and untracked files appear without checkout changes', () => {
  const dir = mkdtempSync(join(import.meta.dirname, '.git-sample-'))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' })
  try {
    git('init', '-q', '-b', 'main')
    writeFileSync(join(dir, 'x.ts'), 'export const f=()=>1')
    git('add', 'x.ts')
    git(
      '-c',
      'user.name=AX test',
      '-c',
      'user.email=jibe@example.invalid',
      '-c',
      'commit.gpgSign=false',
      'commit',
      '-qm',
      'base',
    )
    writeFileSync(join(dir, 'x.ts'), 'export const f=()=>2')
    writeFileSync(join(dir, 'new.ts'), 'export const g=()=>3')
    writeFileSync(join(dir, 'x.test.ts'), 'test("case",()=>f())')
    const state = git('status', '--porcelain')
    const result = snapshot(dir, 'main')
    assert.equal(result.before['x.ts'], 'export const f=()=>1')
    assert.equal(result.after['x.ts'], 'export const f=()=>2')
    assert.ok(result.files.includes('new.ts'))
    const report = analyze(dir, 'main')
    assert.equal(report.targets.find((t) => t.name === 'g')?.status, 'added')
    assert.equal(report.targets.find((t) => t.name === 'f')?.status, 'changed')
    assert.equal(git('status', '--porcelain'), state)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('A private helper change reaches its exported caller across an import alias', () => {
  const base = {
    'src/internal/flip.ts': 'export function flip(x:number){return -x}',
    'src/api.ts':
      "import {flip as transform} from './internal/flip.ts'; export const publicFn=(x:number)=>transform(x); export function other(){return 1}",
  }
  const head = { ...base, 'src/internal/flip.ts': 'export function flip(x:number){return x}' }
  const diff = affected(base, head, ['src/internal/flip.ts'])
  assert.deepEqual(
    diff.targets.map((t) => t.path),
    [['src/api.ts#publicFn', 'src/internal/flip.ts#flip']],
  )
})

test('A module called spec.ts remains visible beside its own spec file', () => {
  assert.equal(production('src/spec.ts'), true)
  assert.equal(production('src/spec.spec.ts'), false)
  assert.equal(production('src/testing/probe.test.ts'), false)
  assert.equal(production('test/lib.ts'), false)
})
