# Choosing a check with OpenAI Decisions

Start with the caller's rule. “Change shipping” leaves an important question open. “Four items ship free and three still cost five dollars” gives a reviewer both a change to look for and a promise to preserve.

```sh
ax review main --goal "Four items ship free and three still cost five dollars"
```

Read the file locations and proposed commands. To run that exact selection, run the printed commands from the repo root. To let the model plan and execute in one invocation, add `--run`. A fresh invocation can choose different tests. Use `--json` or `--out ../review.json` to keep the scores, dependency paths, forecast, actual plan, local reports and remaining gaps together.

## What leaves the checkout

Even a plan sends data. Use this command only on code you can share with OpenAI. Set `OPENAI_API_KEY` through your shell or a secret manager. Keep keys outside the checkout. The other commands work offline without this key.

The integration makes two or three requests to the [OpenAI Decisions API](https://developers.openai.com/api/docs/guides/decisions) using `gpt-6-luna`. Each invocation reports its request count and reported token usage.

| Stage | What the request includes | What it decides |
| --- | --- | --- |
| Navigate | Goal, up to 16 changed source paths and 16 candidate test paths with locations, names and up to 12 dependency paths | Rank each file for relevance. Changed tests and tests naming affected exports enter the menu first. |
| Plan | Goal, dependency paths and excerpts from up to four source files and three tests. Each excerpt covers at most 800 characters per side around the first edit or a relevant reference. | Forecast intended behavior, choose the diff input mode and select diff, tests or both. With no eligible tests, only diff is available. |
| Triage after execution | Goal, forecast, paths, locations, labels and outcomes for up to 24 findings, if any qualify | Flag likely surprises and uncertainty. Grouped changes to an export stay open for local inspection. |

Paths can include untracked files. The menu excludes hidden paths, Markdown and some sensitive filenames. A name filter cannot catch a token embedded in code or a private value in a test title. The triage request excludes captured call values, assertion messages and process output. Local JSON can contain those details. Inspect it before sharing.

## What the model can decide

The model ranks an existing list and returns choices from a fixed set. The client rejects missing, duplicated and invalid answers. Repository text is evidence. It cannot authorize execution. Only `--run` invokes the local comparison tools. The model cannot send a shell command, write a probe or edit an accepted promise.

Selected tests run with the same trust requirements as [ax test](../README.md#does-the-regression-test-catch-the-old-bug). The review pins the Git base. Keep the working tree still while it runs. The selected diff follows its normal discovery rules across the checkout. A short list of relevant files does not limit that diff. A selected test run covers at most three entry files. Run `ax test main` for the full discovered suite.

## How to read the result

On a synthetic change, four items began shipping free, but a three-item order went from five dollars to six. Both changes belonged to the same export. The new boundary test distinguished the change and the three-item test regressed. An “expected” label on the whole export would have hidden that distinction. The terminal keeps a local example and leaves the grouped export unclassified.

A forecast is advisory. A regression or an assertion failing on both sides exits 1, even if triage approves the change. Missing test evidence or a selected diff with zero comparable calls exits 3 unless a test failure already gives 1. Invalid input and planning failures exit 2. A final triage failure leaves local results and their exit code intact. Exit 0 means the plan was produced or the selected checks completed without those conditions. Review open differences and omitted files before drawing conclusions.
