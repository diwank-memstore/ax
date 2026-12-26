# How `jibe` compares two versions

Find a call that behaves differently across two revisions of a trusted TypeScript repository. Each observation keeps its input, provenance, dependency path and outcomes. Open questions become work for an agent or reviewer. The HTML map and Markdown drafts are derived from these records.

**A behavior is the unit of specification. A hole is the unit of work. The map is a derived view.** An unannotated run starts with exported functions and examples. Reviewers decide which of those examples express a shared promise.

**Start with the saved run.** Open [the offline explorer](../examples/results/explorer.html) in a browser. Select `round`, switch the input source between Generated and Candidate, then open [the generated question](../bootstrap/round.md). All 93 baseline-derived inputs agree. The new tests expose seven differences. Who decides which answer is right? See [the specification](../SPEC.md) for how the tool preserves that decision.

## Principles, laws and maxims

- **Specify what a caller can rely on.** Choose an example that separates two plausible implementations. Both sorted and stable deduplication pass on `[a, b, a]`. Only stable deduplication returns `[b, a]` for `[b, a, b]`. See [laws for specifications and abstractions](principles.md).
- **Make the strength of the evidence visible.** “No difference found” requires at least one comparable pair. Otherwise a broken runner could look like a successful refactor. See [Grice’s four maxims for specs, APIs and maps](principles.md#grices-four-maxims).
- **Design for a fresh agent.** Put a concrete input, a source location and the next check together. When a mistake recurs, turn the lesson into a contract, diagnostic or test that the next worker will encounter. See [principles of agent experience](agent-experience.md).

## How one change becomes work

1. Index named functions and arrow functions using TypeScript syntax and a limited static dependency graph. Walk up to three edges from changed code toward callers and keep at most 24 candidates. The inferred source surface may differ from package exports.
2. Mine up to 36 baseline calls per export from tests, examples and source (`--literal`). Generate up to 72 one-argument variations from these alone, then up to 24 inputs from [numbers in the old version of the changed code](#numbers-in-the-changed-code). `--blind` stops there. The default mode adds up to 28 new examples from the candidate, then up to 24 inputs from numbers in the new version. Some variations can fall outside the API's supported domain.
3. Execute synchronous calls on both sides with copied arguments. Compare plain returns, throws and visible argument mutations. Give each input source its own workers and repeat usable calls in reverse order in fresh contexts. Mark unsupported or unstable outcomes inconclusive. An empty sample leaves the export unknown.
4. Group differing witnesses into one decision per export. Missing inputs need fixtures. Failed executions need investigation. A reviewer can merge multiple decisions into one behavior, such as whitespace handling across a predicate and its assertion.

**What keeps a result comparable?** A call has 120 ms to finish. If other programs kept it from running for part of that time, `jibe` tries it once more and gives it a second. A call that is slow by itself doesn't get another try. Either way, a call that times out loses only its own result, and its context is discarded before the next call. A candidate-only timeout or state change cannot consume the baseline worker’s budget or alter its reverse pass. An exhausted budget can still leave untried inputs inconclusive. A module-load failure or stopped worker invalidates its batch.

The worker supplies Node’s URL and binary data constructors and supports `structuredClone` for plain data. It flags reads of unsupported Node globals even when the target catches the error. It also flags detected wall-clock reads and `Math.random()`. This is a limited runtime model. Explicit dates such as `new Date(0)` remain usable.

**One import doesn't rule out the whole file.** `jibe` doesn't run packages or modules such as `node:fs`. A function that never uses them can still be compared, even if the file imports them for something else. A call that does use one is inconclusive, and the result says why, as in “Uses readFileSync from node:fs, which jibe does not run”. You can compare that function with a probe in [`jibe try`](commands.md#ask-your-own-question).

The parts of Node that give the same answer everywhere run for real. They are `node:path`, `createHash` and `createHmac`, `AsyncLocalStorage`, and a few functions from `node:url` and `node:util`. A relative path passed to `path.resolve` is inconclusive, because the answer depends on the folder you run `jibe` in.

Some imports still rule out every function that loads the file, since skipping them could change an answer:

- The file uses the module while it loads, as in `const log = createDebug('app')`.
- The import has no names, as in `import './setup'`, so it's only there for what it does when it loads.
- The name looks like a path alias for a file in the repository, such as `@/setup` or `utils/setup`.
- The code calls `require` for a package, which can be a check for whether it's installed.

Keep in mind that `jibe` can't see anything a package changes just by loading, such as a method it adds to `Array`.

Source resolution is heuristic. Same-name local export lists, direct relative namespace calls and shorthand references are supported. Changes to indexed classes and enums lead to callable consumers or open questions. Direct method replay, renamed exports, re-exports, wrappers, path mappings, dynamic dispatch and namesakes can hide or misattribute calls. The loader supports a subset of relative imports and does not reproduce an arbitrary application's build or runtime. Async flows, callbacks, external I/O and stateful sequences need more work. The control measures observable outputs only. Matching samples cannot establish equivalence or performance.

### Numbers in the changed code

Say free shipping starts at `total >= 50`, and a change makes it `total > 50`. The tests call `shippingFee(10)` and `shippingFee(60)`, and both versions agree on those. Only 50 shows the difference. So `jibe` also tries the numbers it finds in the changed code, plus one on either side. Here that includes 50, 49 and 51.

- **Which numbers.** They come from the declarations that changed and that the export uses, within the same three edges. A changed constant such as `const FREE_SHIPPING = 50` counts. Other numbers in the file don't.
- **Where they go.** Each one replaces a number in a call that `jibe` already knows, one position at a time, including inside arrays and objects. `checkout([{ name: 'pen', price: 10 }])` becomes `checkout([{ name: 'pen', price: 50 }])`. A call with no number in it gets nothing.
- **What comes first.** There's room for about eight combinations of a number and a position. Numbers that are compared with something, or that have a name of their own, go before the rest, and early calls and positions go before later ones.
- **Where they run.** These inputs get workers of their own. A number as large as 90,000,000 can make a function run out of time or memory. That leaves inputs from numbers inconclusive, and the others keep their results.
- **How they're labeled.** The report shows `number` with the file and line where the number is written. Numbers in the old version count as generated inputs. Numbers that only the new version has count as candidate inputs, and so does any number tried in a new call.

This finds a boundary that one argument can reach. If the total adds up several prices, `jibe` changes one price at a time and doesn't work out which price would bring the total to 50. A call with a single item, or a direct call to the helper, is more likely to show the difference.

## Reproduce the four historical comparisons

From the tool directory, create fresh disposable checkouts under `runs/`. Each local `main` is the pinned parent of a change. The candidate is that change's commit. [The manifest](../examples/pairs.json) records both full hashes. Preparation refuses to overwrite existing destinations. The remaining commands can be rerun after preparation and regenerate the bundled results.

```sh
node examples/prepare.mjs
(cd runs/padding && jibe diff main)
npm run upstream
node examples/native.mjs
npm run self
npm run explorer
```

The preparation step fetches Git objects from GitHub. To use existing complete Git clones called `es-toolkit` and `is`, supply their parent directory as the second argument, for example `node examples/prepare.mjs runs ../clones`. The runner checks both revisions, then repeats the three fixes with each restricted input policy and checks that earlier samples are unchanged. The native pass needs `tar`. It imports original source files from Git archives and compares the included observations with Node's own TypeScript execution. The fifth explorer tab uses a synthetic reconstruction of two local `jibe` bugs.

### Findings

Each cell is differing inputs / comparable inputs. The three input columns are disjoint. Earlier sources take precedence over duplicates within a callable. These runs were saved before `jibe` tried numbers from the changed code. A new run repeats all of these inputs and adds some, so its totals are higher.

| Historical change | Baseline calls | Generated variations | Candidate only | Total | Changed / sampled exports | Unknown exports |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [es-toolkit · padding](https://github.com/toss/es-toolkit/commit/66ef48a28b5dad4e054d0ced542b7214abe01375) | 0/27 | 13/216 | 7/7 | 20/250 | 3/3 | 0 |
| [is · numeric strings](https://github.com/sindresorhus/is/commit/47415dc46aaa27ad491393af87978e873cb9fbb1) | 0/6 | 4/22 | 4/4 | 8/32 | 2/2 | 0 |
| [es-toolkit · rounding](https://github.com/toss/es-toolkit/commit/3fa33c95a942b9837f8940487a4ce0055015b09b) | 0/21 | 0/72 | 7/16 | 7/109 | 1/1 | 0 |
| [es-toolkit · uniqueness optimization](https://github.com/toss/es-toolkit/commit/c29a5bc4371356fbefb0d02836e2ccd07b89e710) | 0/88 | 0/522 | — | 0/610 | 0/13 | 9 |

The control had 11 inconclusive attempts (three original, eight generated). The explorer's provenance bar counts attempts, including these. Altogether 1,001 of 1,012 pairs were comparable and 35 differed. All 2,002 comparable outcomes agreed with direct execution. This checks replay fidelity on the selected calls. It cannot validate inferred ownership, input representativeness or intent.

The four changes were selected for inspection. The shared mutation rules include whitespace and combining marks chosen with knowledge of the examples. No per-repository annotations, inputs or configuration were supplied to the diff. `--blind` excludes candidate examples from the input pool. It does not make this a held-out study.

## Bootstrap a specification

```sh
jibe bootstrap --out candidate-spec.md
jibe bootstrap --report examples/results/round.json --out round-question.md
jibe verify --json
```

Compare [the raw draft](../bootstrap/draft.md) with [SPEC.md](../SPEC.md). The generator uses literal test titles and the first directly called named import. For example, one test calls `mine` to prepare inputs before testing `bindsTo`. The edited spec points to `bindsTo`. Review each suggested link, define the supported domain, assign a durable behavior ID and describe the observable guarantee. Leave questions without evidence open. The report-based draft offers witnesses and questions when there is no suitable test.

For this project, the reviewed marker identifies the edited reference contract. It records an editorial decision in this prototype and carries no external approval. `spec.lock` pins the ID set. `jibe verify` checks those IDs, source anchors, unique test links, direct calls and actual passing Node test results. Prose changes still need review. The 15 passing links measure test evidence for that fixed set. No adherence score is inferred for the unannotated projects.

`npm run challenge` plants one hand-selected fault per guarantee in its own repository and runs a complete `jibe review` with a stand-in model that is no help. The review must choose the linked test, see it pass before and fail an assertion after, and exit 1. See [the faults](../scripts/faults.mjs) and [the results](../examples/results/challenges.json). These checks establish sensitivity to those faults only. The next useful evaluation would freeze the input policy and try a held-out mix of fixes and behavior-preserving changes.
