import test from 'node:test'
import assert from 'node:assert/strict'
import { holesFor, summarize } from '../src/rules.ts'
import { fromReport, parseContracts } from '../src/spec.ts'
import { render } from '../src/render.ts'
import type { Report, Target, Sample } from '../src/model.ts'

const change: Sample = {
  args: [42],
  origin: 'baseline',
  file: 'api.test.ts',
  line: 1,
  kind: 'test',
  before: '1',
  after: '2',
  result: 'different',
}
const t: Target = {
  id: 'api.ts#f',
  name: 'f',
  file: 'api.ts',
  line: 1,
  path: ['api.ts#f'],
  status: 'changed',
  samples: [change, change],
  note: '',
}
test('A differing export opens one decision and an untested export opens verification work', () => {
  assert.deepEqual(
    holesFor(t).map((x) => x.kind),
    ['decision'],
  )
  assert.equal(
    holesFor({ ...t, status: 'unknown', samples: [], note: 'no seeds' })[0].kind,
    'verification',
  )
})
test('Count exports separately from inputs and retain unknowns', () => {
  const s = summarize([t, { ...t, status: 'unknown', samples: [], id: 'api.ts#g' }])
  assert.equal(s.changed, 1)
  assert.equal(s.sampled, 1)
  assert.equal(s.unknown, 1)
  assert.equal(s.differences, 2)
})
test('Evidence alone cannot approve an inferred contract', () => {
  const draft = fromReport({ targets: [t], repo: 'org/repo', head: 'abc', base: 'def' } as Report)
  assert.ok(draft.includes('Which outcome'))
  assert.throws(() => parseContracts(draft), /Draft/)
})
test('Embedded source strings stay data in offline reports', () => {
  const page = render([{ title: '</script><x-marker>', targets: [t] } as Report])
  assert.ok(!page.includes('</script><x-marker>'))
  assert.ok(page.includes('x-marker'))
})
