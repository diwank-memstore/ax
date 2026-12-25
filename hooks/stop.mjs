import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { assessProbe } from '../src/probe.ts'
import { decide } from '../src/decisions.ts'

const warning = systemMessage => ({ systemMessage: 'jibe: ' + systemMessage })
const prompt = 'Before finishing this review, come up with and run at least one distinguishing example using `jibe try`. Save the result with `--out "$JIBE_TRY_REVIEW/jibe-try.json"`.'
const feedback = {
  proxy: 'The probe checks a proxy. The requested behavior could be missing and give the same result.',
  weak: 'This input does not distinguish a plausible wrong implementation of the same feature.',
  diagnostic: 'A wrong answer could still pass this probe. Make the check fail on a plausible wrong result for the case you chose.',
  unclear: 'jibe could not tell which requested behavior the probe distinguishes.',
  incomplete: 'jibe could not verify a repeatable comparison on both revisions.',
}

const ran = side => side?.code === 0 && !side.incomplete && !side.leaked && typeof side.out === 'string'
// jibe try runs each side twice, so this failure is repeatable. A null exit code
// means that the probe was stopped, for example by a timeout.
function caught(r, base) {
  const { before, after } = r ?? {}
  return r?.base === base && r.verdict === 'one side failed' && ran(before) &&
    Number.isInteger(after?.code) && after.code !== 0 && !after.incomplete && !after.leaked
}
function valid(r, base) {
  return r?.base === base && [null, 'same', 'different'].includes(r.expected) && typeof r.probe === 'string' && r.probe.trim() &&
    ran(r.before) && ran(r.after) && (r.before.out.trim() || r.after.out.trim()) &&
    r.verdict === (r.before.out === r.after.out ? 'same' : 'different')
}

// One directory per reviewer. Reserve each attempt before the network call,
// so repeated stop events cannot spend more or cause an endless continuation.
export async function stop(event, dir, classify = decide) {
  if (!dir || !isAbsolute(dir) || !['Stop', 'SubagentStop'].includes(event.hook_event_name)) return {}
  const file = name => join(dir, name)
  const read = name => JSON.parse(readFileSync(file(name), 'utf8'))
  const save = (name, value) => writeFileSync(file(name), JSON.stringify(value), { mode: 0o600, flag: 'wx' })
  const { root, base, head, goal } = read('review.json')
  if (!event.cwd || realpathSync(event.cwd) !== root) return {}
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  if (git('rev-parse', 'HEAD') !== head || git('status', '--porcelain'))
    return warning('Checkout changed. Start a new review to assess the probe.')
  if (existsSync(file('done.json'))) return {}
  if (typeof goal !== 'string' || !goal.trim() || Buffer.byteLength(goal) > 16_000)
    return warning('Invalid review request. Skipped model review.')
  const path = file('jibe-try.json')
  if (!existsSync(path) && !existsSync(file('asked.json'))) {
    save('asked.json', true)
    return { decision: 'block', reason: prompt }
  }
  const retry = existsSync(file('attempt-1.json'))
  const n = retry ? 2 : 1
  let r
  try {
    const stat = lstatSync(path)
    if (stat.isFile() && stat.size < 40_000_000) r = read('jibe-try.json')
  } catch { /* A missing or invalid report is inconclusive. */ }
  if (retry) {
    const first = read('attempt-1.json')
    if (!r || existsSync(file('attempt-2.json')) ||
        (first?.probe === r.probe && first?.expected === r.expected))
      return warning('No new example to assess. The review remains incomplete.')
  }
  save('attempt-' + n + '.json', r ?? null)
  if (caught(r, base)) {
    // Asking for another example here could replace the one that found a bug.
    save('done.json', { attempt: n, verdict: 'failed' })
    return warning('The example passes on the base and fails on this patch. Check whether the request asked for that.')
  }
  let result = { verdict: 'incomplete' }
  if (valid(r, base)) {
    if (Buffer.byteLength(r.probe) > 16_000) {
      save('done.json', { verdict: 'oversized' })
      return warning('Probe exceeds 16,000 bytes. Skipped model review.')
    }
    try {
      result = await assessProbe(goal, r.probe, r.expected, classify)
    } catch {
      save('done.json', { verdict: 'unavailable' })
      return warning('Decisions unavailable. Probe quality is unchecked.')
    }
  }
  save('assessment-' + n + '.json', result)
  if (result.verdict === 'useful' || retry) {
    save('done.json', { attempt: n, verdict: result.verdict })
    if (result.verdict === 'useful') return {}
    return warning(feedback[result.verdict] + ' Retry limit reached. The review remains incomplete.')
  }
  return {
    decision: 'block',
    reason: feedback[result.verdict] + ' Try one different example with `jibe try` and the same --out path. If blocked, report what you could not check.',
  }
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await stop(JSON.parse(readFileSync(0, 'utf8')), process.env.JIBE_TRY_REVIEW)))
  } catch {
    console.log(JSON.stringify(warning('Could not check the probe. Review remains incomplete.')))
  }
}
