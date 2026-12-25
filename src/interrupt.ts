import type { ChildProcess } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setImmediate as turn } from 'node:timers/promises'

// Ctrl-C and kill end jibe without running a finally block. That would leave
// the tests it started running, and its copies in the temporary folder.
const undo = new Set<() => void>()
const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

function stop(signal: NodeJS.Signals) {
  // Newest first, so programs stop before the folder they use goes away.
  for (const f of [...undo].reverse())
    try {
      f()
    } catch {}
  // End the way the signal asked, so a shell or a script sees an interruption.
  for (const s of signals) process.removeListener(s, stop)
  process.kill(process.pid, signal)
}

// Listen only while there is something to undo. A listener makes Ctrl-C wait
// for the current step, and jibe diff is one long step.
function onInterrupt(f: () => void) {
  if (!undo.size) for (const s of signals) process.on(s, stop)
  undo.add(f)
  return () => {
    if (undo.delete(f) && !undo.size) for (const s of signals) process.removeListener(s, stop)
  }
}

export function stopWithJibe(child: ChildProcess) {
  const forget = onInterrupt(() => child.kill('SIGKILL'))
  child.once('error', forget).once('close', forget)
}

export async function inTemporaryFolder<T>(prefix: string, use: (path: string) => Promise<T>): Promise<T> {
  const path = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  // A program that was just killed can still be writing its last file.
  const remove = () => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  const forget = onInterrupt(remove)
  try {
    return await use(path)
  } finally {
    remove()
    // Ctrl-C also stops a Git command we are waiting for. Let the signal arrive
    // before that failure is reported as an error.
    await turn()
    await turn()
    forget()
  }
}
