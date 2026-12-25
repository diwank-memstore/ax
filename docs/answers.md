# Remembering answers

**Start with `jibe`.** It lists the checkout changes, test files and decision records against HEAD. Use `--base main` for a branch and `--json` for the full inventory. This read-only view runs no project code and makes no pass claim. In a trusted checkout, `jibe --run` compares exported calls and checks decisions. Use `jibe test HEAD` for tests. All examples below are local and require Node 24.

## An exact decision

To keep one JSON return value next to its source, see [the executable MDX example](loop.md). The examples below use the original JSONL format.

An owner says the loser opens next in two-player mode. When X opened and O won, alternating would reward O. Capture the case that distinguishes those interpretations. The example assumes the game exports `nextStarter` from `rules.ts`.

```sh
jibe answer 'Loser opens' --expr 'rules.ts#nextStarter("X","O")' \
  --want '"X"' --reject '"O"' --scope 'two players' \
  --by Owner --source 'PR 42' --why 'Avoid giving the winner the next opening move'
jibe ask HEAD
```

This writes one case to `decisions.jsonl` at the Git root, even on an unchanged checkout. Review and commit it with the check. The recorded person and source are assertions a reviewer can inspect. The tool cannot authenticate them. Recalled notes can help find the source. No external memory service is required.

- Use a repository-relative module path, an exported synchronous function and JSON arguments. The expression is parsed as data. Replay uses the existing bounded TypeScript worker. Run it only on code you trust.
- `--want` and optional `--reject` are JSON values. Preserve the shell quotes around JSON strings. Repeat `--expr` and `--want` in matching order to name several approved cases. If supplying rejections, give one for every case. `--scope` documents the intended callers. A shared function has no runtime concept of player mode. Pass the mode to the check if it changes the expected result.
- Object keys may appear in any order in JSON outcomes. Array order still matters. To require an exception, use `--expr 'cart.ts#fee(-1)' --throws RangeError` or `--throws any` in place of `--want`. A returned string and a thrown exception differ. A timeout or unresolved reference still leaves a gap.
- The older `jibe answer main RULE --keep after --by NAME --source WHERE` form runs a diff. It accepts one difference. A selection covering multiple differences now asks for explicit calls. Existing multi-case records still replay. Grouped questions cannot grant approval to unshown generated variations.

## What is free to change

Some differences don't matter. If nobody minds what order a list of tags comes in, `jibe` shouldn't ask about it on every change. Name the function, and write a small check that says how far the freedom goes.

```ts
// test/check.ts
const sorted = (tags: string[]) => JSON.stringify([...tags].sort())
export const sameTags = (before: string[], after: string[]) => sorted(before) === sorted(after)
```

```sh
jibe answer 'Order of tags is arbitrary' --free 'tags.ts#tags' --within 'test/check.ts#sameTags' \
  --scope 'tag list' --by Owner --source 'PR 42'
```

`jibe ask` then compares the two versions as usual and hands each pair of results to the check. Say `tags(["b","a","b"])` used to return `["b","a","b"]`.

| It now returns | `sameTags` | What `jibe ask` does |
| --- | --- | --- |
| `["a","b","b"]` | true | Shows the difference and doesn't ask. |
| `["b","a"]` | false | Asks. A tag went missing, and nobody said that was fine. |
| `[]` | false | Asks. |

- The check is a pure exported function. It gets the old result, the new result and the list of arguments, and returns true if that change is fine. Results must be JSON. `jibe` still asks about a result such as `undefined`.
- Write `--within any` if nobody minds what the function returns. You have to say so, because “the order doesn't matter” rarely means that.
- The freedom covers what the function returns. `jibe` still asks if a call throws or changes its arguments, and it still reports calls it couldn't run.
- Exact decisions and approved properties on the same function still hold. If a result must always have some quality, record that as an approved property. A freedom only says when to stop asking.
- `jibe` keeps a digest of the check, as it does for a property. A change that also edits the check is judged by the original. If the check can't run, it covers nothing and `jibe` exits 3.
- Each comparison is with the base you name. If a check allows small steps, such as “within one”, several changes in a row can add up to a large one.

`jibe answer main RULE --keep either` is narrower. It records the two answers one call gave, before and after, and a third answer breaks the decision. Records made before this change accept any answer to that call. They have `"want":null` in `decisions.jsonl`. Record those again if you meant the two.

## The property and its current example

A wish to give beginners a chance suggests a check. Can X win at least once when O opens? A single winning line is weak evidence about the experience of a beginner. Record whose preference this is, and leave the interpretation proposed until someone with authority accepts the check.

```sh
jibe answer 'Give beginners a chance' --scope solo --by Owner --source 'Session 2' \
  --property 'test/solo.ts#humanCanWin("O")' \
  --witness 'test/solo.ts#wins("O",[2,7,8,9])' \
  --why 'A first step toward checking that solo rematches are playable'
```

Write the two pure exports in a test helper. The property returns a boolean or `{holds: boolean, cases: positiveInteger}`. A boolean counts as one check. A supplied count is reported by the checker and says nothing about completeness on its own. The witness defaults to an expected value of true. Use `--witness-want` for a different JSON value.

| Observation | Response |
| --- | --- |
| Proposed property fails | Show the evidence and revisit the interpretation. Exit 3. |
| Approved property or exact outcome fails | Identify the decision, source and actual result. Exit 1. |
| Property holds, witness fails | Find a replacement example. Update only the witness object and replay. Exit 3 until repaired. |
| A standalone witness changes | Report an open question. No approved property explains the example. Exit 3. |
| The check cannot run | Resolve the gap, for example a moved export or unsupported dependency. Exit 3. |
| A free function changes within its extent | Show the difference and move on. Exit 0. |
| A free function changes further than that | Ask, as if there were no record. |

Use `--status approved` only with a source for the property itself. Review a promotion or a scope change explicitly. Altering or deleting an existing obligation relative to the base exits 1. Replacing a witness under the same property preserves the decision.

### When the check changes

An agent can make an unbeatable opponent pass by changing `wins > 0` to `cases > 0`. A later checkout might contain both edits. To catch this, `jibe answer --property` saves a SHA-256 digest of the checker file with CRLF normalized to LF. The check can live outside `test/`. Keep it in a small, separate module. Edits to comments or unrelated functions in that file also prompt review.

If the base still has the matching checker, `jibe` runs it against the new code and reports the edit. Otherwise it marks the property unchecked and exits 3 unless a stronger failure takes priority. For older records without a digest, it looks for the exact decision in Git history. Incomplete history can leave a gap.

If the checker changed deliberately, compare it with the recorded version and make sure it still catches the original fault before reviewing a replacement decision. The digest covers the entry file alone. Review imported helpers separately. Someone who edits both the checker and its recorded digest can defeat the comparison once those edits enter the baseline. The digest cannot authenticate the author.

## What replay covers

`jibe ask`, `jibe --run`, `diff`, `test`, `try` and both executing review modes replay saved checks, including on unchanged exports when the command runs. Planning a review does not execute the checks. A failed decision takes precedence over missing evidence. An open question about a measured difference is distinct from an absent measurement.

A direct check of `nextStarter` cannot tell whether the CLI uses it. Keep a caller test or use `jibe try HEAD` with a probe. `jibe ask` reports unmatched changed code even when every recorded function passes. A generated variation is a lead to investigate, especially if it falls outside the function’s input domain.

See the [decision tests](../test/continuity.test.ts), the [tests for what is free to change](../test/free.test.ts) and the [delegation laws](principles.md#five-laws-for-delegated-decisions). These features have regression tests and remain outside the fixed set of guarantees in [SPEC.md](../SPEC.md).
