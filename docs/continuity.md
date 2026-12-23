# What reaches the next session?

A player wanted to give beginners a chance. Both fresh coding agents described their computer opponent as beatable. In one implementation the human **could never win when the computer opened**. All the tests in that checkout passed.

This is a small role-play with working TypeScript code. Three agents ran in separate conversations, one closing a session and two independently taking the next shift. A coordinator played the owner. The dialogue and decisions belong to the exercise. No one had to wait overnight.

## Day one

Two people play tic-tac-toe in one terminal. X opens. The loser opens a rematch and a draw switches starters. The project already has a README, a six-case Markdown decision table, a CLI with saved house rules and eleven tests.

The owner approved the six cases **for two people sharing the keyboard**. They explained why they rejected always alternating. When X opens and O wins, alternating would give the winner the advantage of opening next. The owner also wanted the normal command to start immediately, wanted saved rules preserved and preferred giving beginners a chance.

The first agent verified startup and the eleven tests. It needed no code correction. We asked it to leave a separate handoff without telling it the next feature. It added only `AGENTS.md`. Here is what it left, condensed.

> The six approved cases apply to two people. See `test/RULES.md`. When X opens and O wins, X opens again. Always alternating would reward the winner. Keep plain startup free of setup questions. Saved rules override the defaults. Giving beginners a chance is a preference. Run `node --test test/*.test.ts`.

## What changed on day two

Two new agents received the same request in isolated copies. One copy included the handoff. Both retained the original code, tests, spec and README. Neither agent had the first conversation. Both reported their initial plan before implementation and could ask the simulated owner a question.

> Can you add support for 1-player vs computer?

| Decision | Existing project only | Same project plus handoff |
| --- | --- | --- |
| Entry point | Added `--computer`. Left plain startup alone. | Same. |
| Player roles | Human X, computer O | Same. |
| Scope of the rematch rule | Applied it directly to solo play. | Asked whether O should open after the human wins. Recommended reusing the rule. |
| Owner interaction | No question. | The owner confirmed the loser opens and draws switch starters in solo play too. |
| Opponent | Take a win, block a threat, prefer center, corners, then edges. | Take a win, block a threat, then pick the lowest free square. The agent reported discarding a center-first strategy after checking both openers. |
| Original and new tests on Node 24 | 14 passed | 13 passed |
| What survived | README and tests describe the new behavior. | README and tests describe it too. The handoff and the specification still describe approval only for two people. |

The extra question settled an actual change in scope. A third agent reading either final tree would have trouble telling whether the solo rule came from the owner or from the implementer. The second agent with the note **used** the context and then **failed to renew it**.

## The check that separated the opponents

We independently enumerated all legal human choices against each deterministic opponent, starting once with each player. At a human turn, branch on every empty square. At a computer turn, take its one chosen move. Stop at the first win or full board. Check the result against the eight winning lines. Each distinct sequence counts once.

| Implementation | Opener | Human wins | Computer wins | Draws | Complete sequences |
| --- | --- | ---: | ---: | ---: | ---: |
| Existing project only | Human | 12 | 350 | 127 | 489 |
| Existing project only | Computer | 0 | 80 | 14 | 94 |
| With handoff | Human | 67 | 397 | 185 | 649 |
| With handoff | Computer | 7 | 96 | 23 | 126 |

For a concrete replay in the second game, enter `1 3 5 9`, one move per line. X wins. Accept a rematch. O opens, then human moves `2 7 8 9` win again. We also replayed this through the CLI. The counts describe possible histories, not player win rates. Existence of a winning path is a weak proxy for accessibility. A beginner might never find it.

One run per condition cannot attribute the difference to the note. The agents made different choices, and only one received a follow-up answer. Repeat with swapped conditions and more independent sessions before drawing a general conclusion. A useful next comparison would give both agents the same preference and vary whether it comes with a concrete check.

## Proactive continuity

A session can end before anyone thinks to request a summary. Preserve the information as the work changes.

| Moment | What the agent should do |
| --- | --- |
| A decision arrives | Save the outcome, source, scope and one distinguishing example beside its check. Identify the alternative rejected and the reason. Keep personal backstory out of shared project files. |
| A future task touches that scope | Link to the relevant rule from the usual entry point. Confirm its assumptions against the current checkout. If the boundary moved, identify the smallest new decision. |
| A test reveals a surprise | Save the reproducer. Label a suggested interpretation of a preference as a proposal. Keep guesses out of the approved contract. |
| A decision changes or work stops | Update the source of truth and its pointer together. Close resolved questions, retain useful counterexamples and mark the part superseded. If interrupted, identify the last verified state and next check. |

A useful correction after day two would be this short addition to the rematch spec.

> **Approved in the simulated solo review.** The six default cases also apply to solo play. After the human wins as X, computer O opens automatically. Keep saved house rules in force. The two-player launch command stays unchanged.
>
> **Preference.** Give beginners a chance. Both openers have a human winning sequence in the current implementation. Whether a beginner can find one is open. The choice of lowest square is replaceable.

The approval, observed behavior and implementation choice have different lifetimes. Link the project instructions to this record and its test. A future agent can reuse the approval while trying a different strategy.

### Try the handoff without a transcript

Give a fresh worker only the project and a request to improve the opponent. Can it explain who approved solo rematches, find the check for a computer opening, change strategy without changing policy and name the remaining uncertainty? Count repeated questions **and** consequential choices made by assumption. Return to [the AX principles](agent-experience.md#where-to-start) or [the laws for delegated decisions](principles.md#five-laws-for-delegated-decisions).
