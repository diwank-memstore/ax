import { KnownError, program, Unanswered } from './errors.ts'
import { progress } from './progress.ts'

export type Body = { model: string } & Record<string, unknown>
const seconds = 30
export const unusable = (why = '') =>
  new Unanswered(
    'OpenAI sent an answer that ' + program + " couldn't use. " + (why && why + '. ') + 'Try again.',
  )

// Report the status, and which kind of limit it was. Never repeat the body,
// because OpenAI puts part of a rejected key in it.
export function refused(status: number, model: string, body?: unknown) {
  const { type, code: limit } = (body as { error?: Record<string, unknown> } | undefined)?.error ?? {}
  const code = ' (HTTP ' + status + '). '
  if (status === 401 || status === 403)
    return (
      'OpenAI rejected the key in OPENAI_API_KEY' +
      code +
      'Check that it is current and can use ' +
      model +
      '.'
    )
  if (status === 429 && (limit === 'rate_limit_exceeded' || limit === 'slow_down'))
    return 'OpenAI is limiting how fast you can send requests' + code + 'Wait a minute and try again.'
  if (status === 429 && type === 'insufficient_quota')
    return (
      'Your OpenAI account is out of credit or has reached a spending limit' +
      code +
      'Check its billing and limits. Trying again before that changes will fail.'
    )
  if (status === 429)
    return (
      'OpenAI refused the request because of a rate limit or quota' +
      code +
      'Wait a minute and try again. If it happens again, check your usage and billing.'
    )
  if (status === 408 || status >= 500) return 'OpenAI is unavailable' + code + 'Try again later.'
  return 'OpenAI refused the request' + code + 'Check that your account can use ' + model + '.'
}

// A response the caller can read, or a KnownError that names the cause.
export async function post(
  path: 'responses' | 'decisions',
  key: string,
  request: typeof fetch,
  body: Body,
): Promise<unknown> {
  // fetch reports this as a bad header and quotes the key.
  if (/[^\x21-\x7e]/.test(key))
    throw new KnownError('OPENAI_API_KEY contains a space or another character that no key has. Copy it again.')
  const text = JSON.stringify(body)
  const signal = AbortSignal.timeout(seconds * 1000)
  const late = () => new Unanswered('OpenAI timed out after ' + seconds + ' seconds. Try again later.')
  let response: Response
  progress('Waiting for OpenAI, for up to ' + seconds + ' seconds')
  try {
    response = await request('https://api.openai.com/v1/' + path, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: text,
    })
  } catch {
    if (signal.aborted) throw late()
    throw new Unanswered('Could not reach OpenAI. Check your connection and try again.')
  } finally {
    progress()
  }
  if (!response.ok) {
    const reply = response.status === 429 ? await response.json().catch(() => undefined) : undefined
    throw new Unanswered(refused(response.status, body.model, reply))
  }
  return response.json().catch(() => {
    throw signal.aborted ? late() : unusable()
  })
}

// Local results outlive a failed model call, so say what stopped it. A bug in
// jibe keeps its type here too.
export const cause = (e: unknown) =>
  e instanceof KnownError ? e.message : program + ' failed unexpectedly. ' + String(e)
