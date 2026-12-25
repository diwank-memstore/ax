# How to read a behavioral diff

**A bigger diff, a better test suite and a more correct implementation are three different claims.** Use separate measurements. Otherwise adding generated cases can make a patch look larger, and deleting hard cases can make a system look better.

## What the current run measures

| Question | Unit | Example |
| --- | --- | --- |
| Where might effects be visible? | Candidate exports on static paths | The [padding report](../examples/results/padding.json) reaches three named exports through the changed helper. |
| Where did we see a difference? | Sampled exports with at least one comparable difference | All three had a differing pair. They may share one caller rule. |
| How many pairs differed? | Export and argument tuple on the chosen plan | 20 of 250 comparable calls differed across those three exports. |
| What could we not judge? | Unknown exports and inconclusive attempts, counted separately | The [optimization report](../examples/results/control.json) has 9 unknown exports, 13 sampled exports and 11 inconclusive attempts. All 610 comparable pairs agreed. It measures no performance timings. |
| What evidence backs an accepted promise? | Named guarantee with a resolvable anchor and passing linked test | [The saved verification](../examples/results/verified.json) covers 15 of 15 for `jibe` itself. [The fault run](../examples/results/challenges.json) separately caught 15 of 15 assigned faults. |

An export observed on both sides can have some inconclusive attempts even if other pairs are comparable. Added or removed declarations are one-sided. An unknown, an inconclusive pair and a removed declaration are different things.

For an agreed set of behaviors, define **observed semantic size** as the number of distinct behaviors with at least one differing comparable observation, alongside the number examined. Include changed input counts and missing evidence. With no reviewed mapping, report exports as exports. A three-line edit affecting one critical behavior can require more review than twenty harmless differences.

## Running the new tests against the old code

We checked out [the earlier runner and discovery fixes](https://github.com/diwank-memstore/ax/commit/4a7b523ff120b2b20aa59445b89fddab45a7e8892216cf876cddf5fd336971e5) and ran a current `jibe` binary from outside that checkout on Node 24. Both sides used the dependencies installed at the fix.

```sh
jibe diff HEAD^
jibe test HEAD^ --expect different
```

The diff left six exports unknown and found no differing calls. The new tests constructed fixtures and invoked helpers that literal extraction could not reproduce. Running the checkout's tests directly gave 13 assertion failures on the parent that passed on the fix. The other 15 passed on both sides. All outcomes repeated. None were missing imports or other setup failures.

This demonstrates the value of **running an existing regression test**. The human or agent who wrote it supplied the discriminating case. This comparison says nothing about whether a reviewer would have found it before seeing the fix. The [review pilot](review-pilot.md) asks that separate question.

## What mattered in the first experiment

We separated the sources of inputs in three historical fixes. Each row shows the **additional** evidence from that source. All three sources use the same comparison method.

| Source | Differing / comparable | What it tells us |
| --- | ---: | --- |
| Calls mined from the parent | 0 / 54 | Existing literal examples missed all three fixes. |
| Generic variations of those calls | 17 / 310 | Variations exposed the padding and numeric-string changes. |
| New examples found on the candidate | 18 / 27 | These supplied all seven rounding differences. |

The runner [checks that the restricted modes reproduce the same earlier samples](../examples/run.mjs). The [rounding report](../examples/results/round.json) is a useful failure of discovery. All 93 parent-derived pairs agreed. The candidate supplied `round(1.005, 2)`, revealing `1` versus `1.01`. Hiding input origin would give the generator credit for the upstream author's insight.

The cases were selected and the generator was designed with knowledge of the examples. `--blind` excludes candidate inputs during generation. It cannot remove that selection bias. With the optimization comparison included, the native cross-check matched both sides of all 1,001 comparable pairs. This establishes agreement for the chosen calls and observation format. It leaves representativeness and intent open.

## An earlier experiment with an agreed plan

Before the generic CLI, a separate lab tested a deliberately narrow migration using [tailwind-merge 2.1.0](https://github.com/dcastil/tailwind-merge/tree/v2.1.0) and [2.2.0](https://github.com/dcastil/tailwind-merge/tree/v2.2.0). We chose the plan, intermediate patches and faults for the exercise. They were independent of the maintainers' release criteria. This section records that experiment. The earlier runner is outside this repository.

**The promise.** For `square.both`, a later square size replaces both earlier dimensions. We wanted `w-2 h-6 size-8` to become `size-8`. A partial implementation removed only the width and returned `h-6 size-8`. Changing the conflict list for `size` from `['w']` to `['w', 'h']` fixed this case. An unrelated rule required independent modifier scopes.

**The score.** We chose six behaviors, eight guarantees, nineteen target inputs and three additional observations. Each guarantee earned one point when its target outputs were correct, its anchor resolved and at least one active regression example caught its assigned fault. The support fraction was the sum of those points divided by eight. Extra easy examples could not inflate the denominator or earn bonus points.

| Comparison | Behaviors with a difference | Changed outputs | Supported guarantees | Review |
| --- | ---: | ---: | ---: | --- |
| Baseline to focused fix | 1 / 6 | 6 / 22 | 6 → 8 | Clear |
| Partial fix to focused fix | 1 / 6 | 2 / 22 | 7 → 8 | Clear |
| Weak checks to stronger checks, same implementation | 0 / 6 | 0 / 22 | 7 → 8 | Better evidence only |
| Baseline to a patch that breaks modifier isolation | 2 / 6 | 9 / 22 | 6 → 7 | Hold |
| Baseline to the actual 2.2.0 release | 3 / 6 | 9 / 22 | 6 → 8 | Review extra effects outside the exercise |

Two conclusions follow. A stronger check can add support with no product change. A patch can improve the aggregate while breaking an existing promise. **Review regressions and out-of-scope effects separately from the score.** A hold on a real release means that our narrow exercise requires a decision about the extra effects.

## How to improve against a score

1. Pick a fixed comparison set. Record revision, behavior IDs, inputs, intended changes, preservation rules, observer and fault choices.
2. Open one hole. Find the smallest example that distinguishes a correct solution from a plausible mistake. Change one thing.
3. Rerun the target, the parent behavior and preservation checks. Inspect newly failing rules even if the total improved.
4. Classify the gain. Did caller outcomes change, did evidence improve or did the measurement change?
5. Try independent examples or faults withheld from development. Add accepted discoveries to a new comparison set and measure both revisions again.

**What is pinned today?** [`spec.lock`](../spec.lock) contains IDs only. [`verify`](../src/spec.ts) checks the reviewed marker, membership, anchors, test links and test results. A marker cannot authenticate a review. Changing normative text or weakening an assertion can leave the IDs unchanged. The [challenge runner](../scripts/challenge.mjs) tests a specific set of [faults](../scripts/faults.mjs). Its sensitivity depends on those choices. The eight-point lab score is not a feature of `jibe diff`.

## Did agents catch more regressions?

In a [paired review pilot](review-pilot.md), all four reviewers found the same historical bug. The automatic diff missed it. A reviewer used `jibe try` to reproduce it after identifying a plausible input. Count discovery and reproduction separately. One chosen change cannot establish a detection advantage.

## What would change our minds?

- **Input discovery.** Freeze the generator, then select a held-out set of fixes and behavior-preserving changes. Measure fixes exposed before candidate examples, reviewed false alarms, unsupported exports and elapsed time. Include callbacks and application boundaries.
- **Review quality.** Have reviewers classify the same changes with and without the map. Measure correct decisions, missed regressions and review time. Check whether static edges are mistaken for executed calls.
- **Agent effort.** Compare single-worker and delegated runs on the same tasks and budgets. Include failed attempts, integration work and review. Keep the [agent experience measures](agent-experience.md) separate from the product's behavior score.
- **UX and AX.** Vary one interface choice at a time, such as a compact search summary versus one hit per call. Compare fresh and returning workers separately. A [reversal](ux-to-ax.md#how-to-establish-a-reversal) requires opposite effects on the same outcome. Record uncertainty and check whether memory, channel or role explains the result.
