# Laws and maxims for specifications and abstractions

**What would a competent caller conclude, and what would make that conclusion wrong?** Ask this of a requirement, a function signature, a passing test and the green dot on a diagram.

A **principle** guides a choice. A **law** states a property under named assumptions, so a counterexample can refute it. A **maxim** helps us notice what our words and interfaces imply. The [agent experience principles](agent-experience.md) are hypotheses about how people and agents work. [SPEC.md](../SPEC.md) is the actual contract of this tool.

| During review, ask… | Where to look |
| --- | --- |
| Can a wrong solution satisfy the words? | [Specification principles](#principles-for-writing-a-specification) |
| Does a decomposition or replacement preserve the promise? | [Design laws](#laws-for-reviewing-a-design) |
| What does this result actually establish? | [Evidence laws](#laws-for-interpreting-jibe-evidence) |
| What will a reader infer without being told? | [Grice's maxims](#grices-four-maxims) |

## A running example

A caller displays the tags selected by a user. “Merge tags” leaves at least three decisions open. Which strings count as the same tag? Which spelling survives? What determines order?

> Given ordered lists of strings and a fixed, deterministic key function, return the first spelling of each distinct key, in the order those keys first occur across the lists. Leave the input lists unchanged.

For this example, assume the key is total, has no side effects and produces strings compared by exact equality. An application still has to choose its key. If it supplies the identity function, `"Blue"` and `"blue"` survive separately. If it folds ASCII case, only `"Blue"` survives. Both policies are compatible with the wording above. If the application has no way to choose and users depend on the answer, the specification has a hole.

## Principles for writing a specification

| Principle | Why it matters | Try to break it |
| --- | --- | --- |
| Start with a caller and an observable outcome. | A description of the algorithm can be satisfied while the caller loses data. | “Use a set” permits sorting the result. Would the display keep the first selection first? |
| State assumptions at the boundary. | A guarantee is useful only where the caller can satisfy its assumptions. | Give one helper case-sensitive keys and another case-insensitive keys. Which promised result survives? |
| State what changes and what stays true. | Many regressions live in effects omitted from a return type. | Return the right tags after sorting the input array in place. Check the original array too. |
| Require enough to protect the caller. Leave incidental choices open. | Every unnecessary constraint makes a future substitution more expensive. | Replace a hash set with a linear scan. Which stated requirement would this violate? If latency matters, specify its budget and workload. |
| Pair a general rule with a distinguishing example. | A happy path can fit incompatible policies. | Ask for the smallest input on which two credible implementations disagree. |
| Make each promise independently reviewable. | A single “works” verdict obscures the remaining decision. | If spelling fails but order passes, can the reviewer name the failed rule and its owner? |
| Separate observation, decision and obligation. | A generated test can preserve an existing bug indefinitely. | Reverse the two revisions. The observed direction should reverse. The desired answer should still come from the same caller requirement. |

The [engineering checklist](../AGENTS.md) condenses these into actions for a change.

## Laws for reviewing a design

### 1. Sufficiency under assumptions

Let `K` be the facts we assume about the world, `S` the contract we can implement, and `R` the outcome people need. Ask whether **`K ∧ S ⇒ R`**. Also check that the assumptions can hold together and there is an implementation that can satisfy the contract. A contradiction would make the implication vacuous.

For tags, suppose the display requirement is chronological selection order. A stable merge over *arrival order* is sufficient only if batches arrive in selection order and preserve order internally. Deliver batch two first. The merge can satisfy every local rule while the display violates the requirement. Either establish the ordering assumption or give the interface enough information to restore chronology.

### 2. Substitutability

For a compatible replacement, every previously supported call must remain supported. On those calls, every outcome the replacement may produce must be allowed by the original contract. Include promised errors, effects and histories when defining “outcome.”

In symbols, `D_old ⊆ D_new` and, for each `x` in `D_old`, `Allowed_new(x) ⊆ Allowed_old(x)`. This is a review test for a contract change. Preserve the ability to meet any required progress or termination conditions as well.

A change from accepting `" 1"` to rejecting it is observable. Whether it breaks a promise depends on what callers were entitled to expect about whitespace. A bug fix may intentionally retire a dependency. [The numeric-string draft](../bootstrap/numeric.md) shows the evidence available before that decision.

### 3. Composition

For a fixed key, write `U(xs)` for stable deduplication of one list and `++` for concatenation. Every output key must appear in the input, every input key must appear exactly once in the output, and its representative must be the first one encountered. The positions of those representatives must strictly increase.

These requirements imply useful checks. Each element's first occurrence in a batch is the only possible representative of its key from that batch. Removing later copies locally therefore preserves every candidate for the global first occurrence. This is why the partition law below holds when every batch uses the same key and the original batch order is preserved.

| Property | Check | Fault it can reveal |
| --- | --- | --- |
| Empty input | `U([]) = []` | A default tag appears from nowhere. |
| Idempotence | `U(U(xs)) = U(xs)` | A pass removes only one duplicate at a time. |
| Partition independence | `U(xs ++ ys) = U(U(xs) ++ U(ys))` | A duplicate crossing a batch boundary survives in the batched implementation. |
| Encounter order | `U([b, a, b]) = [b, a]` for distinct keys | An implementation sorts the selected representatives. |
| First spelling | `U(["Blue", "blue"]) = ["Blue"]` for equal keys | A map overwrites the first spelling with the last. |

A sorted deduplicator can pass the first three checks. The fourth exposes it. Even if both helpers pass, the public wrapper can still sort the final list. **Keep a parent check for the wiring.** [The tag experiments](design.md#recursive-specifications) distinguish these failures.

### 4. Representation independence

If two representations start in related states and each allowed operation preserves that relation and produces indistinguishable observations, then a client restricted to those operations sees the same results through any finite sequence of calls. This argument assumes the client cannot reach inside and observe the representation directly.

A useful boundary hides a decision that may change or enforces an invariant that should have one owner. A practical test is to substitute a second implementation under the same public contract. If a caller must now know which one it got, inspect that dependency. See [the research behind these laws](research.md#requirements-and-abstractions).

For example, a list of seen keys and a set are related when they answer every membership question the same way. Inserting the same key preserves that relation. Exposing iteration order or mutable storage gives callers new ways to distinguish them. Keep membership private and track the ordered output separately. Both helpers need the same identity policy even if their loops look different.

<a id="five-laws-for-delegated-decisions"></a>

## Six laws for delegated decisions

Use these as review criteria under the conditions stated. They extend the [AX principles](agent-experience.md). They describe intended properties of a workflow. The current CLI does not enforce all six.

| Law | What must hold | Counterexample to try |
| --- | --- | --- |
| **Conservation of authority** | A transformation alone cannot grant authority. A derived example can carry only the authority of the applicable rule it faithfully instantiates. | Summarize an agent suggestion twice and generate passing tests. It must still be identifiable as a suggestion. |
| **Shared origin of evidence** | Accounts that come from one observation count as one observation. Their agreement can show that each was copied faithfully. It cannot show that the observation was right. | Put a bug in the code. Draft a spec from the code and a test from the spec, then ask a reviewer who relies on the test. All of them agree, and the bug is still there. |
| **Scope of consent** | Every committed obligation must fall within the cases or general rule presented and approved. A compact summary must disclose the effective scope. | Show standard shipping for four items, then try saving free express shipping as part of the same answer. Even two calls to the same export can require separate decisions. |
| **Preservation of unresolved distinctions** | Defer a choice while its alternatives are observationally equivalent for supported callers. Keep the boundary where they diverge available for reconsideration. | Two rules agree whenever the opener wins. Introduce an example where the second player wins. Check whether the earlier agreement gets extrapolated. |
| **Stability under irrelevant context** | With the same evidence, authority and scope, adding unrelated material should preserve the decision. For stochastic agents, measure the rate of reversals over repeated trials. | Add unrelated logs or an extra module. Check which rule the worker follows and whether it can still locate the source. |
| **Persistence of settled decisions** | A current, accessible decision should resolve the same question under unchanged assumptions. Reopen it when scope, authority, conflicting evidence or intent warrants review. | Start a fresh session. A two-player refactor should inherit the existing rule. Adding a new kind of opponent should trigger a scope check. |

**Where to apply them.** [Remembering answers](answers.md) is a useful place to test consent. A grouped question can show one of several differences. The CLI requires explicit expressions when a selection would approve more than one. An agent's proposed interpretation stays provisional until the owner accepts that property. See the [session exercise](continuity.md) for a different risk, extending an earlier rule into a new mode.

A decision can outlive one of its reasons. When a proposal comes up again, recover the tradeoff from the original work. Check which reason still applies. A cheaper implementation can remove an objection about cost while leaving the caller’s requirement intact. A summary of the discussion carries no new authority.

## Laws for interpreting `jibe` evidence

These are narrower. They apply to a fixed export, revision pair, observer and input plan. The linked checks are executable examples of each rule.

| Rule | Rationale and failure case | Implementation evidence |
| --- | --- | --- |
| A difference needs one comparable pair with unequal observations. | A single counterexample refutes agreement on the sampled inputs. A failed loader on one side yields no comparable pair. Even a caught error can hide an unsupported Node global. | [`observe.comparable` and `observe.empty`](../test/replay.test.ts) |
| A sampled match needs at least one comparable pair and zero differences. | Two equal fallback values after a missing runtime dependency could otherwise make a broken runner look correct. Keep any inconclusive attempts visible, even alongside matches. | [`statusOf`](../src/rules.ts) and [caught errors](../test/runtime.test.ts) |
| For fixed code and repeatable inputs, adding candidate-only calls must preserve earlier inputs and their observations. | A hanging call can exhaust the worker budget. A state change can poison the reverse pass. Give each input source separate workers. | [Planning](../test/inputs.test.ts) and [end-to-end replay](../test/evidence.test.ts) |
| Adding a test must preserve every test the baseline would have run. | A new passing test sits closer to the change than an existing failing one. Stopping at the closest test in the combined tree drops the failure. Search each revision separately and run both sets. | [Required tests](../test/nearest.test.ts) and [a complete review](../test/navigation.test.ts) |
| A claim needs the observation it describes. | A probe prints two fees and only the second changes. That difference cannot support a claim about the first. Name one expression and the value expected on each side. | [Unrelated differences](../test/agent.test.ts) |
| Silence needs a completed check of each changed file. | No tests, no probes and an open question look the same as a clean result if only failures count. Unrelated passing tests hide the same gap. | [Quiet reviews](../test/agent.test.ts) and [files that no test loads](../test/unloaded.test.ts) |
| Another differing input for an already changed export leaves the changed-export count fixed. | A generator can produce hundreds of near-duplicates of one symptom. | [`review.size`](../test/review.test.ts) |
| A draft cannot approve itself. | The newer revision could be the one with the bug. A human decision is needed to promote an example into a guarantee. | [`review.intent`](../test/review.test.ts) and [what the marker checks](evaluation.md) |

## Grice's four maxims

Grice studied cooperative conversation. Here we apply his maxims to the inferences a reader makes from deliberate choices in prose, APIs and diagrams. This translation is a design heuristic. See [the original and related work on APIs and graphics](research.md#communication).

### Quantity — say enough to choose correctly

Readers assume a prominently specified detail matters. Omit a required distinction and they guess. Include the storage representation and they may depend on it.

- **Spec.** Specify equality, first spelling and order. Leave the container open.
- **API.** Add a key parameter when clients must choose identity. Otherwise keep that choice behind the boundary.
- **Map.** Show the changed call and its closest relevant dependency first. Make other callers available on demand.

### Quality — match the strength of a claim to its evidence

A green check, a name like `verified` and a precise percentage invite trust. Unclear evidence makes it easy to mistake a sample for a guarantee.

- **Spec.** Label an assumption, an observed outcome and an approved promise separately.
- **API.** Expose `unknown` when execution failed. A Boolean `unchanged` cannot describe all outcomes.
- **Map.** Distinguish a declared relationship, a static reference, a recorded execution and a passing check.

### Relation — keep what bears on the decision

An irrelevant detail consumes attention and can suggest a causal relationship that nobody has established.

- **Spec.** Tie a rule to a supported use. Chronological display explains why order matters.
- **API.** Group operations around the caller's decision. Keep the storage driver out of a tag comparison.
- **Map.** Starting from a failing result, show the seed and source path that could explain it. Label the path as a possibility until execution establishes more.

### Manner — make competing interpretations distinguishable

Ambiguity survives review when every example fits both interpretations. Consistent terms, explicit units and a boundary example make it visible.

- **Spec.** Replace “normalize tags correctly” with the expected result on `["Blue", "blue"]` under the selected policy.
- **API.** Distinguish a predicate returning `false` from an assertion throwing. Name the effect at the call site.
- **Map.** Write “8 differing inputs across 2 exports.” The phrase “8 changes” leaves the unit to the reader.

**Review exercise.** Ask two people to write the simplest different implementations they think the wording permits. If a supported caller can tell them apart, decide whether that freedom is intentional. If it is, document the freedom. If it is not, add the smallest distinguishing check.

## Asking a person for a decision

Use the four maxims above when the agent is the speaker. **Quantity** limits the request to missing information. **Quality** labels evidence and inference. **Relation** asks whether the answer can change the work. **Manner** makes alternatives concrete.

For delegated work, add an **authority** check. Explain what the answer will settle, the scope it will cover and whether the decision will persist. This is our extension to Grice’s framework.

> In two-player mode the loser opens the next round. If you beat the computer, should it open the rematch too? I recommend reusing the rule, including switching starters after a draw. May I record that for solo mode?

This question leaves the established two-player rule intact and makes the proposed extension visible.
