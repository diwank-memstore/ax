# Remembering answers

**Start with `ax`.** It lists the checkout changes, test files and decision records against HEAD. Use `--base main` for a branch and `--json` for the full inventory. This read-only view runs no project code and makes no pass claim. In a trusted checkout, `ax --run` compares exported calls and checks decisions. Use `ax test HEAD` for tests. All examples below are local and require Node 24.

## An exact decision

An owner says the loser opens next in two-player mode. When X opened and O won, alternating would reward O. Capture the case that distinguishes those interpretations. The example assumes the game exports `nextStarter` from `rules.ts`.

```sh
ax answer 'Loser opens' --expr 'rules.ts#nextStarter("X","O")' \
  --want '"X"' --reject '"O"' --scope 'two players' \
  --by Owner --source 'PR 42' --why 'Avoid giving the winner the next opening move'
ax ask HEAD
```

This writes one case to `ax.answers.jsonl` at the Git root, even on an unchanged checkout. Review and commit it with the check. The recorded person and source are assertions a reviewer can inspect. The tool cannot authenticate them. Recalled notes can help find the source. No external memory service is required.

- Use a repository-relative module path, an exported synchronous function and JSON arguments. The expression is parsed as data. Replay uses the existing bounded TypeScript worker. Run it only on code you trust.
- `--want` and optional `--reject` are JSON values. Preserve the shell quotes around JSON strings. Repeat `--expr` and `--want` in matching order to name several approved cases. If supplying rejections, give one for every case. `--scope` documents the intended callers. A shared function has no runtime concept of player mode. Pass the mode to the check if it changes the expected result.
- Object keys may appear in any order in JSON outcomes. Array order still matters. To require an exception, use `--expr 'cart.ts#fee(-1)' --throws RangeError` or `--throws any` in place of `--want`. A returned string and a thrown exception differ. A timeout or unresolved reference still leaves a gap.
- The older `ax answer main RULE --keep after --by NAME --source WHERE` form runs a diff. It accepts one difference. A selection covering multiple differences now asks for explicit calls. Existing multi-case records still replay. Grouped questions cannot grant approval to unshown generated variations.

## The property and its current example

A wish to give beginners a chance suggests a check. Can X win at least once when O opens? A single winning line is weak evidence about the experience of a beginner. Record whose preference this is, and leave the interpretation proposed until someone with authority accepts the check.

```sh
ax answer 'Give beginners a chance' --scope solo --by Owner --source 'Session 2' \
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

Use `--status approved` only with a source for the property itself. Review a promotion or a scope change explicitly. Altering or deleting an existing obligation relative to the base exits 1. Replacing a witness under the same property preserves the decision.
### When the check changes

An agent can make an unbeatable opponent pass by changing `wins > 0` to `cases > 0`. A later checkout might contain both edits. To catch this, `ax answer --property` saves a SHA-256 digest of the checker file with CRLF normalized to LF. The check can live outside `test/`. Keep it in a small, separate module. Edits to comments or unrelated functions in that file also prompt review.

If the base still has the matching checker, `ax` runs it against the new code and reports the edit. Otherwise it marks the property unchecked and exits 3 unless a stronger failure takes priority. For older records without a digest, it looks for the exact decision in Git history. Incomplete history can leave a gap.

If the checker changed deliberately, compare it with the recorded version and make sure it still catches the original fault before reviewing a replacement decision. The digest covers the entry file alone. Review imported helpers separately. Someone who edits both the checker and its recorded digest can defeat the comparison once those edits enter the baseline. The digest cannot authenticate the author.

## What replay covers

`ax ask`, `ax --run`, `diff`, `test`, `try` and both executing review modes replay saved checks, including on unchanged exports when the command runs. Planning a review does not execute the checks. A failed decision takes precedence over missing evidence. An open question about a measured difference is distinct from an absent measurement.

A direct check of `nextStarter` cannot tell whether the CLI uses it. Keep a caller test or use `ax try HEAD` with a probe. `ax ask` reports unmatched changed code even when every recorded function passes. A generated variation is a lead to investigate, especially if it falls outside the function’s input domain.

See the [decision tests](../test/continuity.test.ts) and the [delegation laws](principles.md#five-laws-for-delegated-decisions). These features have regression tests and remain outside the fixed set of guarantees in [AX.md](../AX.md).
