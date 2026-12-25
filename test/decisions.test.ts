import assert from 'node:assert/strict'
import test from 'node:test'
import { decisionClient, type Question } from '../src/decisions.ts'

const questions: Question[] = [
  { type: 'predicate', name: 'covered', instructions: 'Is there an example?' },
  {
    type: 'choice',
    name: 'next',
    instructions: 'What would help?',
    choices: [
      { value: 'test', description: 'Add a fixture' },
      { value: 'review', description: 'Ask a reviewer' },
    ],
  },
]
const covered = { name: 'covered', type: 'predicate', probability: 0 }
const next = { name: 'next', type: 'choice', choice: 'review', confidence: 1 }

test('Batch JSON questions and match out-of-order Decisions answers by name', async () => {
  const input = { examples: ['a', 'b'] }
  const client = decisionClient('stub', async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/decisions')
    assert.equal(init?.method, 'POST')
    assert.equal(init?.redirect, 'error')
    assert.ok(init?.signal instanceof AbortSignal)
    const headers = new Headers(init.headers)
    assert.equal(headers.get('authorization'), 'Bearer stub')
    assert.equal(headers.get('content-type'), 'application/json')
    assert.deepEqual(JSON.parse(String(init.body)), {
      model: 'gpt-6-luna',
      input: [{ role: 'user', content: [{ type: 'input_json', data: input }] }],
      questions,
    })
    return Response.json({ answers: [next, covered], usage: { total_tokens: 45 } })
  })
  assert.deepEqual(await client(input, questions), {
    answers: {
      covered: { type: 'predicate', probability: 0 },
      next: { type: 'choice', choice: 'review', confidence: 1 },
    },
    tokens: 45,
  })
  const noUsage = decisionClient('stub', async () => Response.json({ answers: [covered, next] }))
  assert.equal((await noUsage(input, questions)).tokens, 0)
})

test('Reject missing, duplicate, mismatched and invalid Decisions answers', async () => {
  for (const answers of [
    undefined,
    {},
    [null],
    [covered],
    [covered, covered],
    [covered, next, next],
    [covered, { ...next, name: 'unknown' }],
    [covered, { ...next, type: 'predicate' }],
    [covered, { ...next, choice: 'publish' }],
    [covered, { ...next, confidence: '0.9' }],
    [covered, { ...next, confidence: -0.1 }],
    [{ ...covered, probability: 1.1 }, next],
    [{ ...covered, probability: null }, next],
  ]) {
    const client = decisionClient('stub', async () => Response.json({ answers }))
    await assert.rejects(client({}, questions), /Decisions API/, JSON.stringify(answers))
  }
})

test('Missing credentials and duplicate questions fail before sending input', async () => {
  const request = async () => assert.fail('unexpected request')
  await assert.rejects(decisionClient(undefined, request)({}, questions), /OPENAI_API_KEY/)
  await assert.rejects(decisionClient('stub', request)({}, [...questions, questions[0]]), /unique/)
})

test('Bound the Decisions request with a timeout', async (t) => {
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort())
  const client = decisionClient('stub', async (_, init) => {
    init?.signal?.throwIfAborted()
    return Response.json({ answers: [covered, next] })
  })
  await assert.rejects(client({}, questions), /timed out/)
})

test('Decisions failures keep credentials, headers and raw response text private', async () => {
  const check = (request: typeof fetch, message: string) =>
    assert.rejects(decisionClient('private', request)({}, questions), { message })
  await check(async () => {
    throw Error('Bearer private')
  }, 'Could not reach OpenAI. Check your connection and try again.')
  await check(
    async () => new Response('private', { status: 429, headers: { 'x-note': 'private' } }),
    'OpenAI refused the request because of a rate limit or quota (HTTP 429). ' +
      'Wait a minute and try again. If it happens again, check your usage and billing.',
  )
  await check(
    async () => new Response('private'),
    "OpenAI sent an answer that jibe couldn't use. Try again.",
  )
})
