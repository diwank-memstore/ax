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
    throw Error('Decisions API returned a score outside [0, 1]')
  return value
}

function decode(data: unknown, pending: Map<string, Question>) {
  if (!record(data) || !Array.isArray(data.answers)) throw Error('Decisions API omitted answers')
  const answers = new Map<string, Answer>()
  for (const item of data.answers) {
    if (!record(item) || typeof item.name !== 'string')
      throw Error('Decisions API returned an unnamed answer')
    const question = pending.get(item.name)
    if (!question) throw Error('Decisions API returned an unexpected or duplicate answer')
    pending.delete(item.name)
    const { type, choice } = item
    if (type !== question.type) throw Error('Decisions API returned the wrong answer type')
    if (question.type === 'predicate') {
      answers.set(item.name, { type: 'predicate', probability: score(item.probability) })
    } else {
      if (typeof choice !== 'string' || !question.choices.some((c) => c.value === choice))
        throw Error('Decisions API returned an unlisted choice')
      answers.set(item.name, { type: 'choice', choice, confidence: score(item.confidence) })
    }
  }
  if (pending.size) throw Error('Decisions API omitted one or more answers')
  const count = record(data.usage) ? data.usage.total_tokens : undefined
  const tokens = typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : 0
  return { answers: Object.fromEntries(answers), tokens }
}

export function decisionClient(apiKey: string | undefined, request: typeof fetch): Decide {
  return async (input, questions) => {
    if (!apiKey?.trim()) throw Error('Set OPENAI_API_KEY to use the Decisions API')
    const pending = new Map(questions.map((q) => [q.name, q]))
    if (pending.size !== questions.length) throw Error('Decision question names must be unique')
    const body = JSON.stringify({
      model: 'gpt-6-luna',
      input: [{ role: 'user', content: [{ type: 'input_json', data: input }] }],
      questions,
    })
    const signal = AbortSignal.timeout(30_000)
    let response: Response
    try {
      response = await request('https://api.openai.com/v1/decisions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiKey.trim(), 'Content-Type': 'application/json' },
        body,
        signal,
        redirect: 'error',
      })
    } catch {
      throw Error(signal.aborted ? 'Decisions API timed out' : 'Could not reach the Decisions API')
    }
    if (!response.ok) throw Error('Decisions API returned HTTP ' + response.status)
    const data = await response.json().catch(() => {
      throw Error(signal.aborted ? 'Decisions API timed out' : 'Decisions API returned invalid JSON')
    })
    return decode(data, pending)
  }
}

export const decide: Decide = (input, questions) =>
  decisionClient(process.env.OPENAI_API_KEY, fetch)(input, questions)
