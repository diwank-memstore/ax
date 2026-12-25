import { KnownError, program } from './errors.ts'

export type Body = { model: string } & Record<string, unknown>
const seconds = 30
export const unusable = (why = '') =>
  new KnownError(
    'OpenAI sent an answer that ' + program + " couldn't use. " + (why && why + '. ') + 'Try again.',
  )

// Report the status alone. OpenAI repeats part of a rejected key in the body.
export function refused(status: number, model: string) {
  const code = ' (HTTP ' + status + '). '
  if (status === 401 || status === 403)
    return (
      'OpenAI rejected the key in OPENAI_API_KEY' +
      code +
      'Check that it is current and can use ' +
      model +
      '.'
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
  const late = () => new KnownError('OpenAI timed out after ' + seconds + ' seconds. Try again later.')
  let response: Response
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
    throw new KnownError('Could not reach OpenAI. Check your connection and try again.')
  }
  if (!response.ok) throw new KnownError(refused(response.status, body.model))
  return response.json().catch(() => {
    throw signal.aborted ? late() : unusable()
  })
}

// Local results outlive a failed model call, so say what stopped it. A bug in
// jibe keeps its type here too.
export const cause = (e: unknown) =>
  e instanceof KnownError ? e.message : program + ' failed unexpectedly. ' + String(e)
