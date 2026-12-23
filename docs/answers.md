# Remembering answers

**Status: sketch.** The commands work and [the rules below have tests](../test/answers.test.ts). None of this is a guarantee in `AX.md` yet.

`ax diff` asks the same question on every run, and each new agent takes it to the same person. This keeps the answer and turns it into a check.

## The loop

1. `ax ask main` lists what needs a decision. Exports reached from one changed declaration share a question.
2. The agent passes the suggested query to MemStore's `recall`. Someone may have decided this already, in another repo, a PR or a meeting.
3. If nobody has, the agent asks the person, then saves the reply with `record(confirmation="full_review")`, which returns an ID.
4. `ax answer main "Padding makes a numeric string invalid" --keep after --by NAME --source memstore:ID` writes one line to `ax.answers.jsonl`.
5. Later runs replay those calls. They stay quiet while the answer holds and exit 1 when it breaks.

## Two places, two jobs

| | `ax.answers.jsonl` in the repo | MemStore |
| --- | --- | --- |
| Holds | Exact calls and the outcome wanted | The rule, the reason and who said it |
| Good at | Deciding pass or fail, offline and in CI | Finding a decision nobody remembers making |
| Must not | Guess whether a rule covers a new input | Settle a check |

A real recall showed why they are separate. It found the right notes in four seconds and kept the owner's decisions apart from an agent's suggestions. It also described 14 inputs as baseline when 2 were. That is fine for finding a decision and unsafe for enforcing one.

`ax` never contacts MemStore. The agent already has those tools, and `ax` needs no credentials.

## Rules

- **An answer names an outcome, never a diff.** Swap the two revisions and it still says which side is right.
- **An agent cannot decide.** `--by` and `--source` are required. `ax` cannot verify them, so a reviewer should read new lines in the pull request.
- **Changing an answer is loud.** If the change under review edits or removes one, `ax ask` says so and exits 1.
- **Related is not covered.** A new input on a decided export is still a question. The earlier rule is shown beside it.
- **"Either is fine" is an answer.** `--keep either` stops the question without fixing the outcome.
- **No evidence is not silence.** Exports with nothing to compare, and decided calls that could not run, are counted and exit 3.

## Known gaps

- Only exports affected by the current change are rechecked.
- A renamed or moved export counts as removed, so its decision reads as broken.
- Thrown errors match on their full message, so rewording one breaks the answer.
- Nothing notices when MemStore later corrects a decision that the file still cites.

## What MemStore would need

A way for a tool to add a question. Its Review page already holds decisions with options, and can pass one to a teammate. If `record` accepted an open question, an agent could leave it there and `checkin` would bring back the answer.
