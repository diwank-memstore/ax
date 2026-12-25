# Reviewing a change with OpenAI

Start with the caller's rule. “Change shipping” leaves an important question open. “Four items ship free and three still cost five dollars” gives a reviewer both a change to look for and a promise to preserve.

```sh
jibe review main --goal "Four items ship free and three still cost five dollars"
```

This page covers two modes. The default asks OpenAI Decisions to plan from short excerpts. [`--agent`](#let-a-full-model-write-the-probes) lets a full model read the code and write new probes. In both, `jibe` chooses the tests that must run and local results decide the exit code.

Read the file locations and proposed commands. To run that exact selection, run the printed commands from the repo root. To let the model plan and execute in one invocation, add `--run`. A fresh invocation can choose different tests. Use `--json` or `--out ../review.json` to keep the scores, dependency paths, forecast, actual plan, local reports and remaining gaps together.

## What leaves the checkout

Even a plan sends data. Use this command only on code you can share with OpenAI. Set `OPENAI_API_KEY` through your shell or a secret manager. Keep keys outside the checkout. The [draft review](slim.md) and [model checks for a question or decision](loop.md#optional-model-checks) also send data when you add `--ai`.

The integration makes two or three requests to the [OpenAI Decisions API](https://developers.openai.com/api/docs/guides/decisions) using `gpt-6-luna`. Each invocation reports its request count and reported token usage.

| Stage | What the request includes | What it decides |
| --- | --- | --- |
| Navigate | Goal, up to 16 changed source paths and 16 candidate test paths with locations, names and up to 12 dependency paths | Rank each file for relevance. Changed tests and tests naming affected exports enter the menu first. |
| Plan | Goal, dependency paths and excerpts from up to four source files and three tests. Each excerpt covers at most 800 characters per side around the first edit or a relevant reference. | Forecast intended behavior, choose the diff input mode and add diff, more tests or both. |
| Triage after execution | Goal, forecast, paths, locations, labels and outcomes for up to 24 findings, if any qualify | Flag likely surprises and uncertainty. Grouped changes to an export stay open for local inspection. |

Paths can include untracked files. The menu excludes hidden paths, Markdown and some sensitive filenames. A name filter cannot catch a token embedded in code or a private value in a test title. The triage request excludes captured call values, assertion messages and process output. Local JSON can contain those details. Inspect it before sharing.

## What the model can decide

The model ranks an existing list and returns choices from a fixed set. The client rejects missing, duplicated and invalid answers. Repository text is evidence. It cannot authorize execution. Only `--run` invokes the local comparison tools. In this mode the model cannot send a shell command, write a probe or edit an accepted promise.

### Tests the model cannot leave out

For each changed file, `jibe` follows imports and quoted file paths outward until it reaches a test. Those nearest tests always run, along with every changed test. The model can add tests to this list. It cannot remove one. The plan prints the reason for each file.

**A candidate cannot replace the baseline's evidence.** `jibe` searches each revision by its own imports and runs both sets. Suppose a cart test fails after a fee changes, and the same change adds a passing test for one item. The new test is closer to the fee. Both run, and the cart test still fails the review. If nothing leads from a changed file to a test in either revision, the whole suite runs, even when the candidate adds the first direct test. When tests or their helpers change, both review modes also run the selected baseline tests against both implementations. The earlier suite can expose a changed assertion or a missing case even if all the new tests pass. A changed expectation needs investigation and exits 3 unless a checkout failure takes priority. Deleted files are reported and included from the baseline within the file cap. A test that moves counts as moved if only its relative paths changed.

The first version let the model pick three tests. On the 15 faults in `npm run challenge`, its picks included a test that catches the fault 4 times. The nearest tests include one 15 times. `challenge` now plants each fault in its own repository and runs a complete `jibe review --run` with a stand-in model that adds nothing and calls every regression expected. All 15 reviews exit 1 because the linked test regressed. On 54 further random one-operator edits, the full suite caught 22 and the nearest tests caught the same 22, using 1.7 of 12 files on average.

Selected tests run with the same trust requirements as [jibe test](commands.md#does-the-regression-test-catch-the-old-bug). The review pins the Git base. Keep the working tree still while it runs. The selected diff follows its normal discovery rules across the checkout. A short list of relevant files does not limit that diff. A run covers at most 40 test files. If more are required, the review lists the gap and exits 3. Run `jibe test main` for the full discovered suite.

## How to read the result

On a synthetic change, four items began shipping free, but a three-item order went from five dollars to six. Both changes belonged to the same export. The new boundary test distinguished the change and the three-item test regressed. An “expected” label on the whole export would have hidden that distinction. The terminal keeps a local example and leaves the grouped export unclassified.

A forecast is advisory. A regression or an assertion failing on both sides exits 1, even if triage approves the change. Missing test evidence, a deleted test or a selected diff with zero comparable calls exits 3 unless a test failure already gives 1. So does a changed file that no test imports and no diff compared. Passing tests that never import a file say nothing about it. Invalid input and planning failures exit 2. A final triage failure leaves local results and their exit code intact. Exit 0 means the plan was produced or the selected checks completed without those conditions. Review open differences and omitted files before drawing conclusions.

## Let a full model write the probes

```sh
jibe review main --goal "Make standard shipping free for four or more items. Express still costs twelve dollars." --agent
```

This runs the required tests and, at the same time, asks `gpt-6.2-astra` (low effort, UltraFast) to look for behavior the tests miss. The model reads both revisions through the [Codex CLI](https://developers.openai.com/codex/noninteractive) and proposes up to four findings. Each is one expression with the value it claims for each revision. `jibe` then evaluates every expression itself, twice per side. Here the only existing test passes and the change still has a side effect:

```text
Tests · 1 files · 1 passing
Probes · 2 of 2 claims confirmed · 3 of 3 checks held · gpt-6.2-astra · low · ultrafast · 10s · 36356 tokens
  BREAKS GOAL  total([1,1,1,1], true) - 4  12 → 0
    model says  Express shipping drops from $12 to $0 for carts with four or more items.
    who  cart.ts total passes the item count and express flag to shippingFee.
  FITS GOAL  total([1,1,1,1]) - 4  5 → 0
    model says  Standard shipping drops from $5 to $0 for carts with four or more items.
    who  cart.ts total defaults to standard shipping and passes the item count to shippingFee.
  HELD  total([1,1,1], true) - 3  12
  HELD  total([1,1,1]) - 3  5
  HELD  total([])  5
```

The first line of a finding is what ran. “Model says” is commentary that nothing checked.

Install `@openai/codex` or set `JIBE_CODEX` to its path. `jibe` does not depend on it. The mode needs `OPENAI_API_KEY`, and does not use a saved Codex login or your Codex configuration.

### What this mode can read and run

**It sends more than excerpts.** The model can read any tracked or unignored file in both revisions, plus installed dependencies, and what it reads goes to OpenAI. Hidden files and names that suggest secrets are deleted from its copies first and listed in the report. A secret inside an ordinary file is not detected. Code that imports a withheld file cannot be probed.

Model-written code runs in the Codex sandbox. It can read the two copies, the dependencies, Node and Codex. It can write to one temporary directory. It has no network, no access to your home directory or other projects, and no inherited environment variables. The network block relies on an experimental Codex proxy, so `jibe` first runs its own check inside the sandbox. If that check can reach a local port or read a private file, nothing written by the model runs. We tested this on Linux only.

Your existing tests still run outside the sandbox, with the same trust requirements as `jibe test`.

### What counts as a finding

**The expression has to show the claim.** An early version accepted any difference the probe printed. A model could claim that three items now cost six, print the fees for three and four items, and be believed because the four-item fee changed. Now a claim about `fee(3)` going from 5 to 6 counts only if `fee(3)` is 5 before and 6 after. Any other output is ignored, including a real difference elsewhere in the probe. A claim whose values do not match is “not confirmed” and the review exits 3.

This checks values, not English. If the model observes `fee(4)` and describes three items, `jibe` confirms the values and prints both. Read the expression first.

**The input has to be realistic.** In an early trial the model reported clean refactors as breaking because a getter could return a new value on each read. Each finding must say who would pass that input. Contrived input is reported and never raises an alarm.

### What each exit code needs

| Exit | What it takes |
| --- | --- |
| 1 | A test failed, or a confirmed difference breaks the goal for an existing or plausible caller. That second judgment is the model's. If the change is intended, say so in the goal and run it again. |
| 0 | Every changed code file had a completed check, and nothing was left open. A check is a test that imports the file or a confirmed observation that loaded it. |
| 3 | Anything else. That includes a Codex failure, a changed file nothing checked, a deleted test, a claim that was not confirmed and a gap the model listed. |

**Finding nothing is not enough.** The model also returns up to four “held” observations, expressions that should keep the same value. `jibe` reruns those too. They are how a quiet review shows what it looked at. They cover the inputs shown and no others. Importing or loading a file is also weaker than running its changed line, which `jibe` does not check.

### What we measured

One run per case on `jibe` itself, with the goal “Preserve existing API behavior”. We repeated every case after claims became expressions, because the prompt and answer format changed.

| Cases | Result |
| --- | --- |
| 15 faults from `npm run challenge`, model alone | 15 raised as alarms |
| 16 random edits that no existing test catches | 16 found, 15 raised as alarms |
| 8 refactors that preserve behavior | 0 alarms, and all 8 exit 0 |
| 2 real commits, judged against their own message | Both raised alarms. The differences are real. One is a crash with a tracked `node_modules` link, one is a deliberate change and the others are edge cases. |

Across these 41 runs the model returned 69 findings and 95 held observations. All 164 matched when `jibe` ran them again. One run listed a gap. The median took 24 seconds with four reviews sharing four cores, and the mean used about 72,000 tokens. The shipping example above took 10 seconds on its own.

Running the review on this change exited 3. It said that nothing had checked the `challenge` script, and that an unrelated new test with the same file name could hide a deleted one. The second was a mistake in the new code. It is now fixed and tested.

These are favorable conditions. Planted edits change one operator in a small, typed repository, so the diff points straight at the cause. Four of the eight refactors were used to tune the caller rule. Other repositories and repeated runs are untested. The model has not yet returned a claim here that its expression failed to support, so only the simulated model in our tests exercises that rejection. Compare results on your own past regressions before relying on it.
