# Reviewing a change with OpenAI

Start with the caller's rule. “Change shipping” leaves an important question open. “Four items ship free and three still cost five dollars” gives a reviewer both a change to look for and a promise to preserve.

```sh
ax review main --goal "Four items ship free and three still cost five dollars"
```

This page covers two modes. The default asks OpenAI Decisions to plan from short excerpts. [`--agent`](#let-a-full-model-write-the-probes) lets a full model read the code and write new probes. In both, `ax` chooses the tests that must run and local results decide the exit code.

Read the file locations and proposed commands. To run that exact selection, run the printed commands from the repo root. To let the model plan and execute in one invocation, add `--run`. A fresh invocation can choose different tests. Use `--json` or `--out ../review.json` to keep the scores, dependency paths, forecast, actual plan, local reports and remaining gaps together.

## What leaves the checkout

Even a plan sends data. Use this command only on code you can share with OpenAI. Set `OPENAI_API_KEY` through your shell or a secret manager. Keep keys outside the checkout. The other commands work offline without this key.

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

For each changed file, `ax` follows imports and quoted file paths outward until it reaches a test. Those nearest tests always run, along with every changed test. If nothing leads from a changed file to a test, the whole suite runs. The model can add tests to this list. It cannot remove one. The plan prints the reason for each file.

The first version let the model pick three tests. On the 15 faults in `npm run challenge`, its picks included a test that catches the fault 4 times. The nearest tests include one 15 times, and `challenge` now fails if that changes. On 54 further random one-operator edits, the full suite caught 22 and the nearest tests caught the same 22, using 1.7 of 12 files on average.

Selected tests run with the same trust requirements as [ax test](../README.md#does-the-regression-test-catch-the-old-bug). The review pins the Git base. Keep the working tree still while it runs. The selected diff follows its normal discovery rules across the checkout. A short list of relevant files does not limit that diff. A run covers at most 40 test files. If more are required, the review lists the gap and exits 3. Run `ax test main` for the full discovered suite.

## How to read the result

On a synthetic change, four items began shipping free, but a three-item order went from five dollars to six. Both changes belonged to the same export. The new boundary test distinguished the change and the three-item test regressed. An “expected” label on the whole export would have hidden that distinction. The terminal keeps a local example and leaves the grouped export unclassified.

A forecast is advisory. A regression or an assertion failing on both sides exits 1, even if triage approves the change. Missing test evidence or a selected diff with zero comparable calls exits 3 unless a test failure already gives 1. Invalid input and planning failures exit 2. A final triage failure leaves local results and their exit code intact. Exit 0 means the plan was produced or the selected checks completed without those conditions. Review open differences and omitted files before drawing conclusions.

## Let a full model write the probes

```sh
ax review main --goal "Make standard shipping free for four or more items. Express still costs twelve dollars." --agent
```

This runs the required tests and, at the same time, asks `gpt-6.2-astra` (low effort, UltraFast) to look for behavior the tests miss. The model reads both revisions through the [Codex CLI](https://developers.openai.com/codex/noninteractive), writes small probes and proposes up to four findings. `ax` then runs every probe again itself, twice per side. Here the only existing test passes and the change still has a side effect:

```text
Tests · 1 files · 1 passing
Probes · 2 of 2 claims reproduced · gpt-6.2-astra · low · ultrafast · 7s · 35393 tokens
  BREAKS GOAL  Express shipping drops from $12 to $0 for carts with four or more items.
    who  cart.ts, total(prices, true), passes the cart length and express flag to shippingFee.
      - 4 5 12
      + 4 0 0
```

Install `@openai/codex` or set `AX_CODEX` to its path. `ax` does not depend on it. The mode needs `OPENAI_API_KEY`, and does not use a saved Codex login or your Codex configuration.

### What this mode can read and run

**It sends more than excerpts.** The model can read any tracked or unignored file in both revisions, plus installed dependencies, and what it reads goes to OpenAI. Hidden files and names that suggest secrets are deleted from its copies first and listed in the report. A secret inside an ordinary file is not detected. Code that imports a withheld file cannot be probed.

Model-written code runs in the Codex sandbox. It can read the two copies, the dependencies, Node and Codex. It can write to one temporary directory. It has no network, no access to your home directory or other projects, and no inherited environment variables. The network block relies on an experimental Codex proxy, so `ax` first runs its own check inside the sandbox. If that check can reach a local port or read a private file, nothing written by the model runs. We tested this on Linux only.

Your existing tests still run outside the sandbox, with the same trust requirements as `ax test`.

### What counts as a finding

A difference that reproduces is real, but may not matter. In an early trial the model reported clean refactors as breaking because a getter could return a new value on each read. Each finding must now say who would pass that input. Contrived input is reported and never raises an alarm.

Exit 1 means a test failed, or a reproduced difference breaks the goal for an existing or plausible caller. That second judgment is the model's. If the change is intended, say so in the goal and run it again. Exit 3 means missing evidence, including a Codex failure or an alarming claim whose probe could not run. “Read but not run” lists what the model noticed and could not test. Finding nothing is not proof that nothing changed.

### What we measured

One run per case on `ax` itself, with the goal “Preserve existing API behavior”. A hit needed a reproduced difference, and we checked each claim against the planted edit.

| Cases | Result |
| --- | --- |
| 15 faults from `npm run challenge`, model alone | 15 found |
| 16 random edits that no existing test catches | 16 found, 15 raised as alarms |
| 8 refactors that preserve behavior | 0 alarms |
| 2 real commits, judged against their own message | 1 quiet, 1 with two minor alarms about CLI error messages |

Across 41 runs the median took 11 seconds and the mean used about 70,000 tokens.

We also ran it on the change that added this mode, 14 files against `main`. All tests passed. It showed that we had loosened an exit code by mistake, from 3 to 0 when `ax diff` compares nothing. That is now fixed and tested.

These are favorable conditions. Planted edits change one operator in a small, typed repository, so the diff points straight at the cause. We tuned the caller rule on four of the eight refactors, then added the other four. Other repositories and repeated runs are untested, and one larger change is a small sample. Compare results on your own past regressions before relying on it.
