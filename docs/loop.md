# From a changed call to an executable decision

A change to the path filter made `jibe` skip its own spec implementation.
Should `production("src/spec.ts")` return `true` or `false`?
The answer is in [scope.paths](../SPEC.md). The module `spec.ts` belongs to the
application. The suffix `.spec.ts` marks a test.

## What the loop must preserve

| Step | What the caller can rely on |
| --- | --- |
| Observe | `jibe diff main` works without annotations. It distinguishes baseline, generated and candidate inputs. A changed result supplies a question. |
| Ask | `jibe ask main` shows one example per group and counts the calls still open. An unknown export stays visible even if another call has a decision. |
| Decide | A person or authorized delegate names the outcome, who decided and where. One call covers only those arguments. A model cannot supply the approval. |
| Record | `jibe answer --mdx` writes one readable check beside the module. There is no companion JSON record. |
| Replay | `jibe diff` and `jibe ask` run saved checks locally, even on a clean tree or after the original input disappears. Editing or removing a decision relative to the base fails review. The original exact call still runs. |

[Acceptance tests](../test/loop.test.ts) cover the loop. The existing [guarantees](../SPEC.md)
and `spec.lock` still govern `jibe verify`. This pilot adds no points to that score.

## Walk through the change

Use a trusted TypeScript checkout with a `main` branch. In this example the
checkout contains the source and tests of `jibe` before it had any saved decisions.
The candidate adds `!p.endsWith('/spec.ts')` to the production filter.
The [fault catalog](../scripts/faults.mjs) already contains that change.

```sh
jibe diff main
jibe ask main
```

The first command found one changed export. Four of 28 calls differed.
One came from [a test](../test/source.test.ts) and three were variations.
Eight other exports had no comparable calls. In the original run, the
[optional model check](#optional-model-checks) worded the first question this way.

> Should `production("src/spec.ts")` return `true` (before) or `false` (after)?

Check the source of authority. If nobody can settle the question, leave it open.
Here the project owner delegated this choice and the existing rule settles it.
The decision keeps this exact input visible.

```sh
jibe answer 'Count src/spec.ts as production code' --mdx \
  --expr 'src/paths.ts#production("src/spec.ts")' --want true --reject false \
  --by 'Codex (delegated)' --source 'SPEC.md · scope.paths' \
  --why 'Skipping this module hides the implementation of jibe verify.'
jibe ask main
```

Read the generated [paths.decisions.mdx](../src/paths.decisions.mdx) before committing it.
With the fault still present, replay reports `wanted true, got false` and exits 1.
The other three calls remain open. Fix the code and replay again.

| Experiment in a disposable checkout | Discovery | Decision check | Exit |
| --- | --- | --- | --- |
| First diff | 4 differences and 8 unknown exports | No decisions | 0 |
| Save one decision and ask | 3 other open calls and 8 unknown exports | Broken | 1 |
| Repair and remove the original test file, then commit | No changes | Holds | 0 |
| Reintroduce the fault | 0 comparable calls and 9 unknown exports | Broken | 1 |
| Also flip or delete the saved result | 0 comparable calls and 9 unknown exports | Edited and broken | 1 |

The first and fourth rows are why discovery and replay have separate counts.
To repeat the last comparison offline, run `node --test test/loop.test.ts`.
An exact replay says nothing about the whole input domain.

## What runs

`src/paths.ts` gets `src/paths.decisions.mdx` by convention. Another call adds a
section. Each section has a level-two title, an optional line explaining why,
three bullets for attribution and a fenced `decision` block with one call,
`returns` and an optional `rejects`. Give `jibe answer --mdx` the path from
the repository root. It saves the path relative to the nearest enclosing
`SPEC.mdx`, or to the repository root if there is no book. Arguments and results are JSON.
Only the expected result passes. The rejected value illustrates a mistake.

This small subset of MDX renders as Markdown. The reader parses data and
calls the existing TypeScript replay worker. It never imports MDX, evaluates
JSX or uses the check to generate more examples. Invalid sections stop the
run. Keep other prose, imports and components in ordinary MDX files.
[Other decision kinds](answers.md) still use `decisions.jsonl`.

## Optional model checks

Use `--ai` only when the call and its values can go to OpenAI. Keep
`OPENAI_API_KEY` outside the repository. The walkthrough above runs offline. Add `--ai` to
`jibe ask` or `jibe answer --mdx` when you want a model to check the wording.

- `ask --ai` sends only the first open example, including the export path,
  call, origin and both observations. GPT-6.2 Astra at low reasoning and
  [Ultrafast](https://developers.openai.com/api/docs/guides/ultrafast-mode)
  drafts a question. The [Decisions API](https://developers.openai.com/api/docs/guides/decisions)
  checks it with GPT-6 Luna. A rejected question stays hidden. The measured
  example and the remaining gaps stay visible.
- `answer --mdx --ai` sends the title, export, arguments and expected return to
  [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra)
  at low reasoning through Responses with a strict JSON schema. It checks
  the title against that call. It does not receive the attribution, rationale
  or rejected outcome. Anyone reviewing the change must check those themselves.

Both reviewers choose among `exact`, `broader`, `conflict` and `unclear`.
Only `exact` passes. Missing access, an invalid response or a held review
warns and exits 3. A broken decision still takes precedence and exits 1.
A failed AI-assisted write leaves the decision file untouched. Run without
`--ai` to make an explicitly local decision. Replay never requires a model.

In eight hand-labeled examples, Luna matched six labels and Terra matched
eight. Luna treated “Four items ship free” as too broad for `fee(4)` and
called a universal promise a conflict. Both held the universal promise.
These examples guided the choice of reviewer for this pilot. They give
little information about other repositories. Neither model authenticates
the decision or verifies its source.
