# jibe diff · Behavior specification

**Purpose.** Help a reviewer or coding agent find a concrete consequence of a TypeScript change. The first run must be useful in a trusted repository with no `jibe` annotations. A reviewer decides which observations should become promises.

**Scope.** This is the reference contract for the Node 24 research prototype. It covers named, synchronous, self-contained functions, a bounded subset of TypeScript dependencies and plain-data inputs. An exported callable is a lead. Several leads can represent one user-visible behavior.

<!-- spec:reviewed -->

## How to read a result

| Evidence | What the reviewer can conclude |
| --- | --- |
| Different | This input produced two stable, distinguishable observations. Intent remains open. |
| No difference found | Comparable observations agreed on every sampled input. |
| Unknown | No comparable observation exists. More evidence is needed. |
| Added or removed | This callable has only one side under its current path and name. A move can produce both statuses. |

**Acceptance example.** A change affects one private helper. Three public functions call it. Two inputs for each caller change. Report three affected exports and six input differences. Ask whether these belong to one shared rule. Only a reviewed specification can settle that question.

The following guarantees use stable behavior IDs. Each names one source anchor and one executable example. The initial links came from test discovery. The normative wording and scope were added during design review.

## 1. Locate the change

### `scope.checkout` Compare the requested tree

Resolve the supplied ref to a commit and compare that tree directly with the current checkout. Include staged, unstaged and nonignored untracked source. Preserve the index, checkout and current branch. A ref followed by three dots, such as `main...`, means the merge base of that ref and `HEAD`, as it does in `git diff`. Never move to the merge base for a ref without the dots.

- Anchor `src/git.ts#snapshot`
- Check `test/source.test.ts` · `Local edits and untracked files appear without checkout changes`

### `scope.callers` Follow changed decisions to their callers

A changed private helper can affect a public caller even when the caller’s text is identical. Follow resolved references through named imports and aliases. Present the shortest discovered dependency path for each selected callable. Include same-name local export lists and shorthand value references. Keep a [separate knowledge gap](test/index.test.ts) for each indexed change with no reachable callable, even if a sibling is reachable. Limit the search to three edges and 24 candidates, with an explicit open item when the candidate cap is reached.

- Anchor `src/index.ts#affected`
- Check `test/source.test.ts` · `A private helper change reaches its exported caller across an import alias`

### `scope.paths` Resolve production and test paths separately

A source module named `spec.ts` is eligible for analysis. A dedicated test directory or a suffix such as `.spec.ts` identifies a test. Preserve the distinction when resolving references, collecting inputs and executing modules.

- Anchor `src/paths.ts#production`
- Check `test/source.test.ts` · `A module called spec.ts remains visible beside its own spec file`

## 2. Derive inputs without annotating the target

### `inputs.literal` Preserve the source of each example

Mine plain-data calls from supported tests, examples and source without invoking fixture code. Keep the original file and line, even when several argument lists come from one table. Leave computed callbacks and unsupported values out of literal replay.

- Anchor `src/inputs.ts#mine`
- Check `test/inputs.test.ts` · `Mine plain data calls and leave callbacks and executable fixture expressions alone`

### `inputs.binding` Keep receivers distinct

When a property belongs to a named receiver or its imported alias, require the complete alias. An import of `check as rootCheck` must not associate `root.parse()` with `rootCheck.parse()`. A textual match remains heuristic when the full binding is unavailable.

- Anchor `src/rules.ts#receiverMatches`
- Check `test/inputs.test.ts` · `An imported receiver alias must match completely`

### `inputs.independence` Keep baseline evidence independent

Build the baseline and generated input sets from the baseline alone. Vary one argument per probe. After the generic variations, put the numbers in the baseline's version of the changed code, and one either side of each, where a baseline call has a number. Add candidate-only examples next. Numbers that only the candidate's version has, and numbers tried in a candidate-only call, come last. Give each set its own cap. Deduplicate argument tuples within an export and retain the earliest origin. Adding a candidate case must never evict a baseline case or seed a generated input. [Preserve earlier observations during replay](test/evidence.test.ts) by isolating module state and worker budgets by input source. Inputs from numbers in the code run apart from the others, since a large number can stop a worker.

- Anchor `src/rules.ts#plan`
- Check `test/inputs.test.ts` · `Candidate examples cannot seed generated inputs or evict baseline calls`

### `inputs.provenance` Distinguish modules that export the same name

Search both revisions for namesakes, including unchanged functions. For an ambiguous callable, admit only examples in its own source or calls with a relative import that resolves to that module. A test for one implementation must not be presented as evidence for its namesake. [Direct namespace calls](test/namespace.test.ts) require a matching relative import even when only one export has that name.

- Anchor `src/diff.ts#bindsTo`
- Check `test/inputs.test.ts` · `Unchanged namesakes in other modules do not supply literal examples`

## 3. Observe both executions

### `observe.effects` Compare externally visible outcomes

Run each invocation with a fresh copy of its arguments. Observe supported return values, thrown errors by name and message, and post-call argument changes. Distinguish negative zero from zero. Preserve the original input in the report.

- Anchor `src/replay.ts#replay`
- Check `test/replay.test.ts` · `Returns, thrown messages and argument mutations are observable`

### `observe.repeat` Account for instability

Repeat the usable inputs from each batch in a fresh context in reverse order. A timed-out call is inconclusive. If it spent that time waiting for the processor, as on a busy computer, [try it once more with a longer limit](test/runtime.test.ts) first. Discard its execution context and retain completed observations from other calls. If a result changes, keep that input inconclusive. Treat unresolved imports, timeouts, unsupported returns and asynchronous execution as missing evidence. Treat detected wall-clock and random reads as inconclusive even if the sampled values happen to agree. Repeatability under this check is a limited observation.

- Anchor `src/replay.ts#replay`
- Check `test/replay.test.ts` · `Order-dependent and unsupported executions remain inconclusive`

### `observe.comparable` Require two usable outcomes

Compare the rendered observations only when both executions succeeded as observations. A supported thrown error counts as an outcome. Two matching loader failures provide no evidence of agreement. Reading an [unsupported Node global](test/runtime.test.ts) invalidates the observation even if the function catches the resulting error and returns a fallback. So does using [a module that `jibe` does not run](test/modules.test.ts). Importing that module without using it leaves the observation usable.

- Anchor `src/rules.ts#classify`
- Check `test/replay.test.ts` · `Both outcomes must be comparable before a change can be counted`

### `observe.empty` Keep missing evidence visible

One differing comparable observation establishes a difference for that export. Otherwise at least one comparable pair is needed to report a sampled match. Empty and entirely inconclusive batches must remain unknown.

- Anchor `src/rules.ts#statusOf`
- Check `test/replay.test.ts` · `An empty comparison has a different status from a sampled match`

## 4. Turn observations into review work

### `review.decisions` Route each gap to the right next action

Open a decision for an observed difference. Attach an input that exposes it. Group multiple differing inputs for that export together. An export with no usable inputs needs a fixture. An execution failure needs investigation.

- Anchor `src/rules.ts#holesFor`
- Check `test/review.test.ts` · `A differing export opens one decision and an untested export opens verification work`

### `review.size` Keep measurement units separate

Count changed exports, sampled exports, attempted inputs, comparable differences and inconclusive inputs separately. More examples of one difference must not inflate the count of changed exports. Unannotated runs carry no adherence percentage.

- Anchor `src/rules.ts#summarize`
- Check `test/review.test.ts` · `Count exports separately from inputs and retain unknowns`

### `review.intent` Require author judgment

Bootstrap may propose a behavior from a test or show before-and-after examples. Generated Markdown must remain a draft. A result from the newer revision does not establish a desired outcome. Verification requires reviewed rules, the pinned set of IDs and a linked passing check for each rule.

- Anchor `src/spec.ts#fromReport`
- Check `test/review.test.ts` · `Evidence alone cannot approve an inferred contract`

### `review.portable` Keep the report self-contained

The HTML report must embed the comparison data and support offline inspection of examples, dependencies and open work. Treat text from source and observations as data, including strings that contain a closing script tag.

- Anchor `src/render.ts#render`
- Check `test/review.test.ts` · `Embedded source strings stay data in offline reports`

## Remaining holes

| Kind | Open question | Evidence that would close it |
| --- | --- | --- |
| Specification | When do several exports represent one behavior? | A reviewed grouping with at least one example shared across entry points. |
| Implementation | How should callbacks, iterators and stateful APIs be exercised? | A deterministic fixture adapter that replays an approved sequence on both sides. |
| Verification | Which real changes are missed? | A held-out set of historical fixes and intentional refactors, with the input policy frozen before selection. |
| Knowledge | Which exports can installed consumers actually call? | Resolve package export maps and compare them to the inferred source-level surface. |

## Acceptance policy

Use `jibe verify` for the reviewed checks in this project. Pin the set of guarantee IDs in `spec.lock`. A changed denominator, duplicate rule, missing anchor, ambiguous test or failed linked check must prevent a clean result. Passing checks provide bounded evidence. Assess fault sensitivity separately. Changes to normative prose or the lock still require a reviewer.

Keep the upstream examples as observations until someone responsible for their intended behavior makes a decision.
