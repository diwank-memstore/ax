import test from 'node:test'
import assert from 'node:assert/strict'
import { inspect } from '../src/intent.ts'

const evidence = {
  target: 'src/price.ts#price',
  call: 'price(1)',
  before: '2',
  after: '3',
  origin: 'baseline',
}
const output = (text: string) =>
  Response.json({
    status: 'completed',
    output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
  })

test('A draft needs an exact verdict. Losing either API cannot approve the suggestion.', async () => {
  const seen: string[] = []
  const request: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body))
    seen.push(body.model)
    if (String(url).endsWith('/responses')) {
      assert.deepEqual(JSON.parse(body.input), evidence)
      assert.equal(body.reasoning.effort, 'low')
      assert.equal(body.service_tier, 'ultrafast')
      return output('Should price(1) be 2 or 3?')
    }
    assert.equal(String(url), 'https://api.openai.com/v1/decisions')
    return Response.json({ answers: [{ type: 'choice', name: 'check', choice: 'broader', confidence: 0.9 }] })
  }
  const review = await inspect(evidence, 'test-only', request)
  assert.deepEqual(seen, ['gpt-6.2-astra', 'gpt-6-luna'])
  assert.equal(review.state, 'held')
  assert.ok(!('question' in review))
  const failed = await inspect(evidence, 'test-only', async () => {
    throw Error('private')
  })
  assert.equal(failed.state, 'unavailable')
  assert.doesNotMatch(JSON.stringify(failed), /private|test-only/)
})

test('The durable rule uses a fixed Terra verdict. A model cannot supply the expected result.', async () => {
  const input = { target: evidence.target, args: [1], expected: 2, rule: 'One item costs two' }
  for (const [choice, state] of [
    ['exact', 'pass'],
    ['conflict', 'held'],
    ['unexpected', 'unavailable'],
  ]) {
    const review = await inspect(input, 'test-only', async (_, init) => {
      const body = JSON.parse(String(init?.body))
      assert.deepEqual(JSON.parse(body.input), input)
      assert.equal(body.model, 'gpt-6.1-terra')
      assert.equal(body.reasoning.effort, 'low')
      assert.equal(body.text.format.strict, true)
      return output(JSON.stringify({ choice }))
    })
    assert.equal(review.state, state)
  }
})
