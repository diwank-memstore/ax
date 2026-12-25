import { KnownError } from './errors.ts'
import { post, unusable } from './openai.ts'

export type Question =
  | { type: 'predicate'; name: string; instructions: string }
  | {
      type: 'choice'
      name: string
      instructions: string
      choices: { value: string; description: string }[]
    }
export type Answer =
  | { type: 'predicate'; probability: number }
  | { type: 'choice'; choice: string; confidence: number }
export type Decide = (
  input: unknown,
  questions: Question[],
) => Promise<{ answers: Record<string, Answer>; tokens: number }>

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function score(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)
    throw unusable('The Decisions API returned a score outside [0, 1]')
  return value
}

function decode(data: unknown, pending: Map<string, Question>) {
  if (!record(data) || !Array.isArray(data.answers)) throw unusable('The Decisions API omitted answers')
  const answers = new Map<string, Answer>()
  for (const item of data.answers) {
    if (!record(item) || typeof item.name !== 'string')
      throw unusable('The Decisions API returned an unnamed answer')
    const question = pending.get(item.name)
    if (!question) throw unusable('The Decisions API returned an unexpected or duplicate answer')
    pending.delete(item.name)
    const { type, choice } = item
    if (type !== question.type) throw unusable('The Decisions API returned the wrong answer type')
    if (question.type === 'predicate') {
      answers.set(item.name, { type: 'predicate', probability: score(item.probability) })
    } else {
      if (typeof choice !== 'string' || !question.choices.some((c) => c.value === choice))
        throw unusable('The Decisions API returned an unlisted choice')
      answers.set(item.name, { type: 'choice', choice, confidence: score(item.confidence) })
    }
  }
  if (pending.size) throw unusable('The Decisions API omitted one or more answers')
  const count = record(data.usage) ? data.usage.total_tokens : undefined
  const tokens = typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : 0
  return { answers: Object.fromEntries(answers), tokens }
}

export function decisionClient(apiKey: string | undefined, request: typeof fetch): Decide {
  return async (input, questions) => {
    if (!apiKey?.trim()) throw new KnownError('Set OPENAI_API_KEY to use the Decisions API.')
    const pending = new Map(questions.map((q) => [q.name, q]))
    if (pending.size !== questions.length) throw Error('Decision question names must be unique')
    const data = await post('decisions', apiKey.trim(), request, {
      model: 'gpt-6-luna',
      input: [{ role: 'user', content: [{ type: 'input_json', data: input }] }],
      questions,
    })
    return decode(data, pending)
  }
}

export const decide: Decide = (input, questions) =>
  decisionClient(process.env.OPENAI_API_KEY, fetch)(input, questions)
