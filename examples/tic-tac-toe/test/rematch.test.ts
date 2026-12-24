import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nextStarter } from '../rules.ts'
import { cases, readSpec } from '../spec.ts'

const approved = readSpec(readFileSync(new URL('./RULES.md', import.meta.url), 'utf8'))
for (const [opener, result] of cases) {
  const expected = approved(opener, result)
  test(opener + ' opened, ' + result + ' finished, ' + expected + ' opens next', () => {
    assert.equal(nextStarter(opener, result), expected)
  })
}
