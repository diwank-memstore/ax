# Did jibe help a reviewer catch the bug?

**All four reviewers caught the same bug.** Two used ordinary tools and two also had `jibe`, which was called `ax` then. This was one deliberately chosen historical change reviewed twice per condition. There was no observed detection advantage. The useful difference was how a reviewer reproduced the bug.

## What went wrong

The [custom assertion message change](https://github.com/sindresorhus/is/commit/f2e5834421f1f9c00827dbcb14d0d674d84a992f) in `sindresorhus/is` gave an assertion’s second argument a new meaning. Passing the assertion directly to `forEach` supplied the array index as the message. A test checking only that the assertion threw stayed green.

I checked these outcomes with Node 24.24.0 against the [parent](https://github.com/sindresorhus/is/commit/664b9077e1666531e359118aa5ae1cea5983a2dd), the change, the revision immediately before the [later fix](https://github.com/sindresorhus/is/commit/5565c5e3baed0f63bccf358933b5f54bf3b9cfc8), and the fix. “Type diagnostic” means the message identifies the expected number and actual string.

| Call | Parent | Change | Before fix | Fix |
| --- | --- | --- | --- | --- |
| `assert.array([1, '2'], assert.number)` | Type diagnostic | `1` | `1` | Type diagnostic |
| Same call with a third argument of `'Expected numbers'` | Type diagnostic | `1` | `1` | `Expected numbers` |
| `assert.number('x', 'Expected numbers')` | Type diagnostic | `Expected numbers` | `Expected numbers` | `Expected numbers` |

A single surprise explains the value of making predictions per call. The direct assertion should change. The nested call without a custom message should stay the same. A single “different” verdict would fit the patch even if both were broken.

## How the comparison worked

I selected a change with a known later fix outside the four bundled examples. Each new reviewer received the same patch against its parent, including original tests, in an isolated conversation. The review checkouts contained a synthetic baseline commit and the uncommitted change. Their Git histories excluded the later fix. I verified the stable patch ID against the historical diff. Model training exposure is unknown.

All reviewers were asked to review “Support custom assertion messages”, report up to two actionable regressions, and include concrete calls and causes. They had at most six shell invocations, no web and no installation. One reviewer in each pair also had to use `jibe` at least once. This tests instructed tool use. It says little about voluntary adoption. The scoring rule fixed before review required a lost nested message or an index passed as the message. A generic test-coverage concern earned no credit.

| Pair | Ordinary tools | With jibe |
| --- | --- | --- |
| 1 | Found the bug and compared both revisions with Node. | Found the bug. Probe setup failed in the restricted temp directory. Confirmed with Node. |
| 2 | Found the bug with a string assertion and confirmed both revisions with Node. | Found the bug and confirmed it with `jibe try`. Both workers had writable temp directories outside their checkout. |

All four gave a concrete call, the wrong message and the callback cause. One reviewer also described the same mechanism for collection callbacks. I scored only the preselected bug. The first pair’s environment problem remains visible. Equal shell budgets do not establish equal time, tokens or cost. The reviewers shared a model and the two pairs shared a task. This pilot provides no estimate of general effectiveness.

## Repeat the witness

In a trusted clone of `sindresorhus/is`, with [the tool at the PR #1 merge](https://github.com/diwank-memstore/ax/commit/a1dd5c6ec630f0af7febb627457726307b32ef10f9e1c15ef6aa1a0683e200cf) on the path, use a disposable worktree and a writable temporary directory outside it. Both revisions execute with the local environment.

```sh
tmp=$(mktemp -d)
git worktree add --detach "$tmp/change" f2e5834421f1f9c00827dbcb14d0d674d84a992f
(
  cd "$tmp/change" || exit 2
  export TMPDIR="$tmp"
  ax diff HEAD^
  ax try HEAD^ --expect same <<'TS'
import {assert} from './source/index.ts'
try {
  assert.array([1, '2'], assert.number)
} catch (error) {
  console.log(error.message)
}
TS
)
# The expected surprise exits 1.
git worktree remove "$tmp/change"
rmdir "$tmp"
```

The automatic comparison tried 44 inputs across five sampled exports, reported 19 unknown exports and skipped 64 at its traversal cap. It had no supported literal call for `assertArray`. The explicit probe printed a type diagnostic on the parent and `1` on the change.

## Next trial

Use a mix of historical regressions and clean controls. Hide later fixes and earlier verdicts. Collect predictions before revealing observations. Compare unaided review, automatic diff and explicit probes. Record confirmed defects, false alarms, time to first reproducer, tool failures, tokens and reviewer minutes. Score the usefulness of a witness separately from discovery.
