# Why `jibe` took this shape

A reviewer opens a pull request. The diff changes a helper. Who can tell, on which input, and who should decide whether the change is acceptable?

Start with the [Unicode padding comparison](../bootstrap/padding.md). `jibe` found a path from `pad` to `stringSize`. A new test supplied `pad("👍🏽", 3, ".")`. The two revisions returned `"👍🏽."` and `".👍🏽."`. The same change also reached `padStart` and `padEnd`. The tool can show three affected exports and twenty differing inputs. Whether they express one common rule about the width of a symbol is a decision for the library.

## Three choices

| Unit | Why use it | What exists today |
| --- | --- | --- |
| **A behavior is the unit of specification.** | A promise can span several operations or survive a rewrite. A function name alone cannot tell us who depends on it. | [SPEC.md](../SPEC.md) groups named guarantees. In a new repo `diff` starts with exported callables. Grouping them into behaviors requires review. |
| **A hole is the unit of work.** | A missing policy, a missing fixture and a failing implementation have different owners and different ways to finish. | [`holesFor`](../src/rules.ts) derives questions from results. [`analyze`](../src/diff.ts) adds discovery gaps. |
| **The map is a derived view.** | Line numbers, references and test results move with each revision. Maintaining them by hand would add a second source of truth. | The [report types](../src/model.ts) feed the [HTML renderer](../src/render.ts) and [CLI](../src/cli.ts). A saved report describes one comparison. |

## How an observation becomes a promise

1. **Discover.** Start with `jibe diff main` in a trusted checkout. Keep an input that exposes a difference, its source and both outcomes.
2. **Ask.** Use `jibe bootstrap --report evidence.json` on a saved report. [The rounding draft](../bootstrap/round.md) leaves the answer open. Both revisions can be wrong.
3. **Decide.** A reviewer identifies the supported domain and the caller's requirement. Group related exports when the same decision governs them. Record what must be preserved.
4. **Bind.** For a Node test project following this repository's conventions, `jibe bootstrap` proposes checks and anchors. Compare the [raw test draft](../bootstrap/draft.md) with [the edited spec](../SPEC.md). The namesake test calls `mine` to prepare data. Its real subject is `bindsTo`. Review corrected that link.
5. **Challenge.** Keep an example that would fail on the wrong interpretation. Here `jibe verify` checks the links and test runs. `npm run challenge` separately tests selected faults. The [evaluation notes](evaluation.md) explain what remains unknown.

These are two bootstrap paths. A report generates questions. Test discovery generates candidate links. Neither command resolves product intent or automatically migrates the draft into a reviewed contract.

## Recursive specifications

A recursive specification asks the same questions at every level. What does this caller need? What may each child assume? What must it guarantee? What still belongs to the parent? Stop decomposing when a worker can make and check the change independently. A short leaf can be one decisive test.

Two earlier experiments used tag merging. One put readable Markdown and `@refines` comments above TypeScript functions and generated an editable Excalidraw scene. Another used a Python stub to explore what happens when tag identity is undecided. These were design experiments outside the current CLI.

```mermaid
flowchart TD
    P["Merge tags in encounter order"] -->|requires| A["Deduplicate one batch"]
    P -->|requires| B["Append unseen tags"]
    A -->|uses| K["Shared identity policy"]
    B -->|uses| K
    C["Cross-batch order check"] -->|checks| P
    D["Blue versus blue"] -->|distinguishes| K
```

- **A code hole can hide a spec hole.** The missing key function blocked all three toy checks. Both exact and case-folded keys then passed all three. On `[["Blue", "blue"]]` one policy kept both strings and the other kept only the first. A maintainer could answer a concrete question about identity before writing another helper.
- **Correct children can still be wired incorrectly.** Sorting the final result left both helper checks green. The parent check expected `["red", "blue", "gold"]` from `[["red", "blue"], ["blue", "gold"]]` and failed. The parent owns ordering across batches.
- **A shared decision creates a graph.** Both children depend on the same equality rule. Duplicating that rule in two prompts risks divergent answers. Give it one owner and let both workers use it.

A parent can require **all** child obligations plus a composition condition. Competing approaches such as two identity policies are **alternatives** until someone selects one. A call edge alone says nothing about which relation holds. See [the composition laws](principles.md) and [goal refinement](research.md#requirements-and-abstractions).

## Which hole should an agent pick up?

| Situation | Next action | Status in this repository |
| --- | --- | --- |
| Observed difference or one-sided export | Decide whether to adopt, reject or leave the behavior unspecified. | `decision` |
| No supported calls for a two-sided export | Find a realistic fixture and replay it. | `verification` |
| Unresolved source, limited traversal, failed or unstable observation | Recover the fact that is missing. Keep the inconclusive count visible. | `knowledge` |
| An agreed new outcome is missing | Implement it and run the parent check. | Earlier experiment. Requires an agreed target. |
| A promised preservation case fails | Investigate the regression independently of aggregate gains. | Earlier experiment. Requires a preservation plan. |
| Two plausible policies satisfy all checks | Find a distinguishing input and ask the owner which cases matter. | Earlier experiment. A decision can be documented manually. |

A question can lead to several tasks. One owner can also resolve several questions with the same policy. An [agent handoff](agent-experience.md#a-handoff-an-agent-can-use) should make that relationship explicit.

## Alternatives considered

| Choice | Why we chose it here | When to revisit |
| --- | --- | --- |
| Compare existing code first | A first run in a mature project should yield useful examples before anyone authors a root spec. | For new functionality with no runnable baseline, start with a caller example and an explicit hole. |
| Readable Markdown with stable IDs | A reviewer can read the rule, anchor and check in a normal Git diff. The current parser expects a narrow format. | Embed local Markdown in comments when it will prevent duplication. Consider MDX when executable examples justify another toolchain. |
| A TypeScript index plus selective author links | Symbol resolution handles imported aliases. Stable IDs distinguish the promise from its current location. | Add explicit markers for relationships the index cannot infer, such as a policy shared by unrelated modules. |
| TypeScript and Node 24 first | The target language, compiler API, test runner and probe code fit one runtime. Local execution made it practical to compare source snapshots. | For a multi-language codebase, extract syntax with Tree-sitter and add language-specific binding and execution where needed. Select the runtime by feedback quality, replay cost and observability. |
| One static path per candidate | A short path is cheap to read. The current traversal can miss dynamic dispatch, deep callers and alternate paths. | If the question is which path actually ran, add execution tracing. If consumers cannot import a discovered export, resolve package export maps. |
| Explicit unknowns and a bounded replay budget | The user can distinguish a sampled match from a missing test. A callback-heavy API quickly exhausts literal mining. | Add trusted adapters for callbacks, stateful sequences, async results and external effects once their observables and reset strategy are defined. |
| Questions and review before autonomous edits | A newer result gives direction in time. It says nothing by itself about which outcome is right. | Delegate code changes when intent, write scope and an independent completion check are already available. |

## Content mapping and visualizations

A link can answer three different questions. Use the least expensive mechanism that answers the one at hand.

| Question | Useful mechanism | Failure to watch for |
| --- | --- | --- |
| Where is the declaration or example? | Tree-sitter captures or TypeScript syntax nodes. | Textual names collide. `jibe` initially borrowed `round` examples from the wrong module. |
| Which declaration does this expression refer to? | The TypeScript checker for references, with import and receiver checks for mined calls. | The virtual project does not load every build setting. Some input ownership still relies on heuristics. |
| Which rule does this code serve? | A reviewed ID with an explicit anchor. | A valid link can still point to a helper used only for setup. |

A [TypeScript content mapper](research.md#authoring-and-navigation) can present a virtual TypeScript view of code inside another format and map spans back to the source. That could improve diagnostics inside MDX examples. Deciding whether a paragraph describes a business guarantee is a separate authoring decision. The current package pins TypeScript 5.9.3 and uses its compiler API directly.

The current HTML explorer reads the same data as JSON. The earlier diagram experiment attached source locations and example results to Excalidraw elements. If revived, keep layout edits separate from regenerated facts. Mark declared refinement, static references, observed calls and verification results differently. A test of the public function does not establish that each intermediate function ran.

Useful future map questions include “What is relevant to this hole?”, “What could this edit affect?” and “Why is this node here?” Earlier prototypes tried `focus`, `impact` and `why`. They are design ideas for this CLI. The current commands are listed in [the README](../README.md).

## What we took from Jaunt

[Jaunt](research.md#tools-and-prior-art) makes partial programs and local intent actionable. Keep the typed boundary, explicit gaps, dependency-aware delegation and validation in the target toolchain. The assumption we chose to relax was that someone will maintain a parallel root description of every implementation. A reviewer can adopt one behavior at a time, starting with a concrete disagreement. Shared conventions still belong at the root.
