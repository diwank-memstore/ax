import assert from 'node:assert/strict'
import test from 'node:test'
import { nearestTests } from '../src/navigation.ts'

test('Required tests follow imports and file paths to the nearest test', () => {
  const files = {
    'src/deep.ts': 'export const deep = 1',
    'src/mid.ts': "import { deep } from './deep.js'",
    'src/worker.cjs': 'process.send(1)',
    'src/host.ts': "fork(join(import.meta.dirname, 'worker.cjs'))",
    'src/alone.ts': 'export const alone = 1',
    'test/mid.test.ts': "import '../src/mid.ts'",
    'test/host.test.ts': "import '../src/host.ts'",
    'test/far.test.ts': "import './helper.ts'",
    'test/helper.ts': "import '../src/mid.ts'",
  }
  const near = (...changed: string[]) => {
    const { why, unreached } = nearestTests({ before: files, after: files }, changed)
    return { tests: [...why.keys()], unreached }
  }
  assert.deepEqual(near('src/deep.ts'), { tests: ['test/mid.test.ts'], unreached: [] })
  assert.deepEqual(near('src/worker.cjs'), { tests: ['test/host.test.ts'], unreached: [] })
  assert.deepEqual(near('src/alone.ts'), { tests: [], unreached: ['src/alone.ts'] })
  const { 'test/mid.test.ts': _, ...without } = files
  const deleted = nearestTests({ before: files, after: without }, ['src/deep.ts'])
  assert.deepEqual([...deleted.why.keys()], ['test/far.test.ts'])
})
