// Plain JSON. All paths relative to the target repo. Lines are one-based.
export type Origin = 'baseline' | 'candidate' | 'generated'
export type Sample = {
  args: unknown[]
  origin: Origin
  kind: 'test' | 'example' | 'usage' | 'variation' | 'number'
  file: string // seed call site for variations, the number's own line for numbers
  line: number
  before: string // formatted observation, not HTML
  after: string
  result: 'different' | 'same' | 'inconclusive'
}
export type Target = {
  id: string // file#export
  name: string
  file: string
  line: number
  path: string[] // dependency trail from target to changed symbol (inclusive)
  status: 'changed' | 'no difference found' | 'unknown' | 'added' | 'removed'
  samples: Sample[] // all attempted cases, sample size may be hundreds
  note: string // skip or limitation, empty if none
  newer?: string[] // files behind this result that also changed in commits only the base has
}
export type Hole = {
  kind: 'decision' | 'knowledge' | 'verification'
  id: string // target id or file
  message: string
}
// Commits the base has and the checkout doesn't.
export type Behind = {
  commits: number
  mergeBase: string | null // null if the two share no commit here
  files: string[] // changed by those commits and still different in the checkout
}
export type Report = {
  repo: string // owner/name or directory basename
  base: string // full SHA
  head: string // SHA or SHA + ' + working tree'
  ref: string // main
  behind?: Behind // absent if the checkout contains the base
  title: string // commit subject
  files: string[] // all changed files
  source: string[] // changed production TS files
  targets: Target[]
  holes: Hole[]
  notes: string[]
  summary: {
    sampled: number
    changed: number
    unknown: number
    attempts: number
    differences: number
    inconclusive: number
    baseline: number
    candidate: number
    generated: number
  } // origins = total inputs tried per origin
}
