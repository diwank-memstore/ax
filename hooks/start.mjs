// Set JIBE_TRY_REVIEW to the printed directory for one trusted review.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const base = git('rev-parse', '--verify', '--end-of-options', (process.argv[2] || 'main') + '^{commit}')
const root = git('rev-parse', '--show-toplevel')
if (process.cwd() !== root || git('status', '--porcelain')) throw Error('Start in a clean repository root.')
const goal = readFileSync(0, 'utf8').trim()
if (!goal || Buffer.byteLength(goal) > 16000) throw Error('Supply the original request on stdin (up to 16,000 bytes).')
const dir = mkdtempSync(join(tmpdir(), 'jibe-review-'))
const review = { root, base: git('merge-base', base, 'HEAD'), head: git('rev-parse', 'HEAD'), goal }
writeFileSync(join(dir, 'review.json'), JSON.stringify(review), { mode: 0o600 })
console.log(dir)
