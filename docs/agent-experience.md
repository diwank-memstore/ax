# Eight principles of agent experience

**An agent arriving with an empty conversation should be able to find the relevant promise, make a bounded change, detect a mistake and recover.** The test of good agent experience (AX) is how much effort that takes at a given level of correctness.

These eight working principles are design hypotheses. Each has a reason, a concrete way to apply it and a way to challenge it. [Laws and maxims](principles.md) covers the separate question of what the system promises callers.

## 1. Defaults

**Put the useful action on the ordinary path.** An optional index or command helps only when the agent knows to use it. Every extra discovery step competes with the task for attention.

`bin/ax diff main` shows a first differing call without asking the target project to adopt a schema. Help a worker get from an ordinary failure to the relevant example with one command. Keep the full record available separately.

**Probe.** Remove the tutorial. Do fresh workers still find and run the decisive check? Measure how often they miss it and how long it takes to reach it.

## 2. Locality

**Keep the promise near the decision and derive everything that moves.** Repeating an explanation at every call site makes it easy for one copy to become stale. A root document is useful for shared rules and navigation.

Use a durable ID for a reviewed guarantee. Resolve the current symbol, references and line numbers from code. A source path is a location at one revision. It can change when the guarantee stays the same.

**Probe.** Add unrelated modules. Count files and tokens read before an unfamiliar worker correctly explains the expected behavior. A local task should still require roughly local context.

## 3. Actionable feedback

**Give the smallest useful next move.** A verdict such as “drift detected” makes every worker rediscover the example. A before/after pair with provenance lets the next worker challenge the claim immediately.

Show the input, both outcomes, origin, place to look and how to replay. A generated input needs its seed location. The location alone may contain a different literal.

**Probe.** Give a fresh worker only the report and the checkout. Can it reproduce the difference on its first try? If the report lacks a necessary fixture, record that gap.

## 4. Discrimination

**Choose a check that rejects a plausible wrong solution.** An agent can satisfy an example by accident, especially when the example omits the boundary in dispute.

For stable deduplication, sorted input hides a final sort. Use `[b, a, b]`. In `ax`, dropping post-call mutations can leave every return value intact. [The replay checks](../test/replay.test.ts) inspect the arguments too.

**Probe.** Introduce that fault in a disposable copy. Check that the linked assertion fails for the intended reason. A crash before the assertion tells us little.

## 5. Recoverability

**Make an attempt cheap to interrupt, undo and repeat.** Partial edits, reused fixtures and shared ports can make the next run depend on the last worker.

Isolate mutable state. Record external effects. A probe that reaches an external service needs an explicit replay strategy. Use trusted checkouts for `ax`. Its execution limits do not provide a security boundary.

**Probe.** Interrupt a worker halfway through. Have a second worker repeat the check from a clean copy. Compare both observations and any durable side effects.

## 6. Handoff

**Persist the question and its evidence with the work.** Chat history is expensive to reconstruct and often unavailable to the reviewer. State what would close the hole.

A small handoff includes the goal, source pointer, witness, change scope, next check and remaining uncertainty. A worker investigating an ambiguity can finish by presenting two plausible answers and the input that separates them.

**Probe.** Remove the conversation. Can the next person or agent resume without repeating discovery or inventing an acceptance criterion?

## 7. Independent verification

**Split work when workers can check their results independently.** Two agents editing the same policy and its only acceptance test can make a mistake self-consistent. Parallel work also has coordination costs.

Separate fixture discovery from index changes where their interfaces are stable. Keep one writer for shared configuration and an owner for the integrated result. An independent verifier should be able to reject the patch against an agreed criterion.

**Probe.** Introduce a defect on one branch while another branch evolves. Can the verifier isolate the cause and name the failed promise? If workers repeatedly block on a shared decision, settle that decision first.

## 8. Composition

**Keep the parent's observable check after delegating children.** Ordering, identity, retries and error propagation often belong to the connection between correct parts.

Each child can produce a valid ordered list while the combining wrapper sorts the final output. In `ax`, two sound sets of probes can still be combined incorrectly if candidate examples displace baseline ones.

**Probe.** Change only the wiring. Run [the input independence check](../test/inputs.test.ts) and then a full comparison. Which check detects the violation? See [recursive specifications](design.md#recursive-specifications).

## A handoff an agent can use

This example is assembled from the [numeric-string report](../examples/results/numeric.json). It illustrates a proposed work format. Today's [`Hole` type](../src/model.ts) contains just `kind`, `id` and `message`.

| Field | Example |
| --- | --- |
| Question | Should leading whitespace invalidate a numeric string for both public entry points? |
| Evidence | Generated `" 1"` changes `isNumericString` from `true` to `false`. The assertion changes from returning `undefined` to throwing `TypeError`. |
| Scope | Inspect `source/index.ts` and the seeds in `test/test.ts` at lines 589 and 594 in the baseline. Keep the comparator unchanged. |
| Replay | After [preparing the checkouts](../README.md#reproduce-the-four-historical-comparisons), run `(cd runs/numeric && ../../bin/ax diff main --blind)` from the repository root. |
| Closure | The API owner chooses the policy. Check the predicate and assertion together on accepted and rejected inputs, including trailing whitespace. Leave other whitespace classes open unless agreed. |

## When a swarm helps

In the following proposed split, workers can collect evidence in parallel while the policy remains a single decision.

| Worker | Bounded task | Completion evidence |
| --- | --- | --- |
| Caller investigator | Read-only search for consumers of both APIs. | Examples of reliance on whitespace behavior, with revision and source. |
| Fixture investigator | Work in a separate checkout. Vary leading, trailing and internal whitespace. | Reproducible pairs with valid controls and provenance. |
| API owner | Compare the findings and decide the supported input domain. | One shared acceptance rule and any explicit exceptions. |
| Implementer | Apply the agreed policy in the shared module. | Focused patch and passing examples. |
| Integration reviewer | Recheck the public contract independently. | Evidence that predicate and assertion agree on validity and retain their respective effects. |

Splitting by export too early invites two incompatible whitespace policies. A small change with one disputed rule may need only one worker and a reviewer.

**Evaluate the workflow.** Repeat matched tasks with a fixed model, tools and budget. Compare total spend across all attempts per independently accepted change. Also report failures, reviewer minutes, elapsed time and regressions. With zero accepted changes, report the failures and cost directly. A faster agent that transfers work to a reviewer may have saved nothing. See [agent interface research](research.md#agents-and-context) and [the evaluation plan](evaluation.md).
