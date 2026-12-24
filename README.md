# ax diff main

Find a call that behaves differently across two revisions of a trusted TypeScript repository. Each observation keeps its input, provenance, dependency path and outcomes. Open questions become work for an agent or reviewer. The HTML map and Markdown drafts are derived from these records.

**A behavior is the unit of specification. A hole is the unit of work. The map is a derived view.** An unannotated run starts with exported functions and examples. Reviewers decide which of those examples express a shared promise.

## Principles, laws and maxims

- **Specify what a caller can rely on.** Choose an example that separates two plausible implementations. Both sorted and stable deduplication pass on `[a, b, a]`. Only stable deduplication returns `[b, a]` for `[b, a, b]`. See [laws for specifications and abstractions](docs/principles.md).
- **Make the strength of the evidence visible.** “No difference found” requires at least one comparable pair. Otherwise a broken runner could look like a successful refactor. See [Grice’s four maxims for specs, APIs and maps](docs/principles.md#grices-four-maxims).
- **Design for a fresh agent.** Put a concrete input, a source location and the next check together. When a mistake recurs, turn the lesson into a contract, diagnostic or test that the next worker will encounter. See [twenty-three principles of agent experience](docs/agent-experience.md).

## Project guide

| If you're looking for… | Read |
| --- | --- |
| The rationale, counterexamples and tests for the principles | [Laws and maxims](docs/principles.md) |
| The current contract and its executable checks | [AX.md](AX.md) |
| Why these units, what we tried and what we deferred | [Design decisions](docs/design.md) |
| Papers, type theory, Jaunt and comparable tools | [Research and prior art](docs/research.md) |
| How to design for agents, review an API or split work | [Principles of agent experience](docs/agent-experience.md) · [One-page version](https://diwank-memstore.github.io/ax/) ([source](site/index.html)) |
| Where human UX carries over to agents and where tactics may reverse | [57 comparisons across 10 traits](docs/ux-to-ax.md) · [Filterable guide](docs/ux-to-ax.html) (open locally) |
| How to interpret diff size, scores and regressions | [Evidence and evaluation](docs/evaluation.md) |
| Did reviewers with `ax` catch more bugs? | [Four reviews of one historical regression](docs/review-pilot.md) |
| When should an agent revisit an earlier decision? | [Proposed trial on Prettier’s history](docs/institutional-memory.md) |
| How to save a decision, its scope and its executable check | [Remembering answers](docs/answers.md) |
| What carries over when a new agent takes over tomorrow? | [One solo game request, two fresh sessions](docs/continuity.md) |
| A short checklist for making a change | [AGENTS.md](AGENTS.md) |

**Start with the saved run.** Open [the offline explorer](examples/results/explorer.html) in a browser. Select `round`, switch the input source between Generated and Candidate, then open [the generated question](bootstrap/round.md). All 93 baseline-derived inputs agree. The new tests expose seven differences. Who decides which answer is right? See [the specification](AX.md) for how the tool preserves that decision.

## Try it locally

Use Node 24 (tested on 24.24.0), npm, Git and a POSIX shell. The native cross-check also needs `tar`. Begin at the repository root.

```sh
npm ci --ignore-scripts
chmod +x bin/ax
export PATH="$PWD/bin:$PATH"
ax verify
npm test
npm run typecheck
npm run challenge
```

In the project you want to inspect, run **`ax`**. It lists changes and recorded decisions against HEAD without executing the project. Try `ax --base main` for a branch. In a trusted checkout, `ax --run` compares calls and replays decisions, including those on unchanged exports. It shows gaps and suggests a next check. For tests, run `ax test HEAD`. See [how to record an exact outcome or a proposed property](docs/answers.md).

**Only use trusted code.** Diff executes code from both revisions. The limited loader and worker timeouts are for repeatability. They do not provide a security boundary. Verification runs local tests. The optional native comparison imports upstream code directly. Review saved inputs and source references before sharing a report.

From the root of a trusted Git checkout with a `main` ref, try these commands. The target needs no annotations or configuration. The tool does not install target dependencies.

```sh
ax diff main
ax diff main --literal
ax diff main --blind
ax diff main --out ../evidence.json --html ../review.html
ax holes main
ax bootstrap --report ../evidence.json --out ../questions.md
```

`ax diff main` compares your checkout, including local changes, with `main` as it is now. If a teammate has added commits to `main` that you don't have yet, their work shows up as a difference too. `ax` says when that happens and names the files. To see only your own changes, use `ax diff "$(git merge-base main HEAD)"`.

`ax diff` exits 0 if it compared at least one call, even if the answers differ. It exits 3 if something changed and it couldn't compare any call, because that isn't a pass. Changes to tests, Markdown and plain text don't count. It also exits 3 if it couldn't check a saved decision. A decision that no longer holds still exits 1, and a mistyped command exits 2.

Add `--json` for machine output. `ax holes` returns a JSON list of open items. Use `ax report A.json B.json --html review.html` to combine saved reports without replay.

### Ask your own question

`ax diff` finds its own inputs. If you made the change, you often know a better one. `ax try` runs one probe against two copies of the repository and compares what it prints. Say what you expect before you see the answer.

```sh
ax try main --expect same <<'EOF'
import { parse } from './src/api.ts'
console.log(parse(' 1'), parse('1 '))
EOF
```

The probe is an ordinary Node module, so async calls, classes, callbacks and Node built-ins all work. Relative imports resolve from the directory you run it in. Exit codes are 0 when nothing contradicts you, 1 for a surprise, 2 for a usage error and 3 when there is no evidence. A probe that fails on both sides, prints nothing, varies between runs or loads the live checkout through a linked package counts as no evidence.

The comparison covers complete UTF-8 stdout up to 8 MiB per run, with temporary checkout paths normalized. A longer stream or invalid UTF-8 means no evidence. The terminal shows a short diff, with an excerpt if the first change would be hidden. Use `--json` for captured output. Stderr is diagnostic only.

**Use trusted probes and tests.** Both run twice per side with the dependencies installed in your checkout. They inherit your environment except for a few variables including `OPENAI_API_KEY`. They can access real services and files.

### Does the regression test catch the old bug?

```sh
ax test main
ax test main test/api.test.ts --expect different --out ../tests.json
```

`ax test` runs the checkout's Node tests against both source trees. Use it when examples need setup, helpers or async calls. A test **distinguishes** the change when it fails on a Node assertion against the base and passes against the checkout, twice. The reverse is a **regression**. On [our own earlier fix](docs/evaluation.md#running-the-new-tests-against-the-old-code), this found 13 witnesses where literal call extraction found none.

With no paths, it discovers `*.test.ts`, `*.spec.ts`, `test.ts` (root or test directory) and their JS, ESM and CommonJS equivalents. Use exact file paths to narrow the run. If a test or helper changed, ax also runs the **baseline suite** against both source trees, twice per side. This preserves the old fixtures even if a new import fails on the base. Identical test trees share one run in each direction. A path can name a deleted test. The JSON report keeps checkout results in `tests` and `summary`, with the separate old suite under `baseline` when rerun.

An old assertion that previously passed and now fails is a **changed expectation**. Check the behavior before updating its example. A stronger opponent may defeat yesterday’s winning sequence while a different sequence still wins. A missing test name may also signal a rename. The report matches counts by file and suite-qualified name for that hint. It pairs repeat executions within a suite by location and name. Keep helpers under `test/`, `tests/`, `__tests__/`, `spec/` or `specs/`. Files under `fixtures/` and `__fixtures__/` also follow the test suite. Store production data outside those directories. Other files come from each respective revision. No package test script runs.

An assertion failing on both sides or a regression exits 1. A changed expectation, a missing or renamed case, an old assertion failing on both trees or missing evidence exits 3. Gaps include import errors, skipped cases, timeouts, unstable results and empty suites. Usage errors exit 2. Otherwise the exit code is 0 unless `--expect different` lacks a witness or `--expect same` finds one, which exit 1. Use `--timeout-ms` to change the 60 second budget per suite run. A pass on both sides only says the test passed twice on each.

In CI, treat exit 3 as a request for review. A recorded decision about a call cannot explain every changed assertion. Check each changed expectation before accepting a new example. A missing comparison can produce the same exit code, so inspect the report.

### Let OpenAI help review the change

Use `ax review` only when you can share code with OpenAI. Set `OPENAI_API_KEY` in your environment. The first command plans a review from short excerpts. The second makes a fresh plan and runs the selected checks on trusted code. The third lets a full model read both revisions and write new probes, which `ax` reruns itself. It needs the Codex CLI.

```sh
ax review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars."
ax review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars." --run --out ../review.json
ax review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars." --agent
```

The [Decisions integration](docs/review.md) ranks source locations and tests, predicts the intended change and can add `ax diff` or more tests. The tests closest to each changed file always run. A local regression still fails if the model labels it expected. Read [what each mode sends](docs/review.md#what-this-mode-can-read-and-run) before using `--agent`. Use the individual commands for an offline review or to run an exact plan.

## Reproduce the four historical comparisons

From the tool directory, create fresh disposable checkouts under `runs/`. Each local `main` is the pinned parent of a change. The candidate is that change's commit. [The manifest](examples/pairs.json) records both full hashes. Preparation refuses to overwrite existing destinations. The remaining commands can be rerun after preparation and regenerate the bundled results.

```sh
node examples/prepare.mjs
(cd runs/padding && ax diff main)
npm run upstream
node examples/native.mjs
npm run self
npm run explorer
```

The preparation step fetches Git objects from GitHub. To use existing complete Git clones called `es-toolkit` and `is`, supply their parent directory as the second argument, for example `node examples/prepare.mjs runs ../clones`. The runner checks both revisions, then repeats the three fixes with each restricted input policy and checks that earlier samples are unchanged. The native pass imports original source files from Git archives and compares the included observations with Node's own TypeScript execution. The fifth explorer tab uses a synthetic reconstruction of two local `ax` bugs.

### Findings

Each cell is differing inputs / comparable inputs. The three input columns are disjoint. Earlier sources take precedence over duplicates within a callable.

| Historical change | Baseline calls | Generated variations | Candidate only | Total | Changed / sampled exports | Unknown exports |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [es-toolkit · padding](https://github.com/toss/es-toolkit/commit/66ef48a28b5dad4e054d0ced542b7214abe01375) | 0/27 | 13/216 | 7/7 | 20/250 | 3/3 | 0 |
| [is · numeric strings](https://github.com/sindresorhus/is/commit/47415dc46aaa27ad491393af87978e873cb9fbb1) | 0/6 | 4/22 | 4/4 | 8/32 | 2/2 | 0 |
| [es-toolkit · rounding](https://github.com/toss/es-toolkit/commit/3fa33c95a942b9837f8940487a4ce0055015b09b) | 0/21 | 0/72 | 7/16 | 7/109 | 1/1 | 0 |
| [es-toolkit · uniqueness optimization](https://github.com/toss/es-toolkit/commit/c29a5bc4371356fbefb0d02836e2ccd07b89e710) | 0/88 | 0/522 | — | 0/610 | 0/13 | 9 |

The control had 11 inconclusive attempts (three original, eight generated). The explorer's provenance bar counts attempts, including these. Altogether 1,001 of 1,012 pairs were comparable and 35 differed. All 2,002 comparable outcomes agreed with direct execution. This checks replay fidelity on the selected calls. It cannot validate inferred ownership, input representativeness or intent.

The four changes were selected for inspection. The shared mutation rules include whitespace and combining marks chosen with knowledge of the examples. No per-repository annotations, inputs or configuration were supplied to the diff. `--blind` excludes candidate examples from the input pool. It does not make this a held-out study.

## How one change becomes work

1. Index named functions and arrow functions using TypeScript syntax and a limited static dependency graph. Walk up to three edges from changed code toward callers and keep at most 24 candidates. The inferred source surface may differ from package exports.
2. Mine up to 36 baseline calls per export from tests, examples and source (`--literal`). Generate up to 72 one-argument variations from these alone (`--blind` includes both sets). The default mode adds up to 28 new examples from the candidate. Some variations can fall outside the API's supported domain.
3. Execute synchronous calls on both sides with copied arguments. Compare plain returns, throws and visible argument mutations. Give each input source its own workers and repeat usable calls in reverse order in fresh contexts. Mark unsupported or unstable outcomes inconclusive. An empty sample leaves the export unknown.
4. Group differing witnesses into one decision per export. Missing inputs need fixtures. Failed executions need investigation. A reviewer can merge multiple decisions into one behavior, such as whitespace handling across a predicate and its assertion.

**What keeps a result comparable?** A timed-out probe loses its own result. Its context is discarded before the next call. A candidate-only timeout or state change cannot consume the baseline worker’s budget or alter its reverse pass. An exhausted budget can still leave untried inputs inconclusive. A module-load failure or stopped worker invalidates its batch.

The worker supplies Node’s URL and binary data constructors and supports `structuredClone` for plain data. It flags reads of unsupported Node globals even when the target catches the error. It also flags detected wall-clock reads and `Math.random()`. This is a limited runtime model. Explicit dates such as `new Date(0)` remain usable.

Source resolution is heuristic. Same-name local export lists, direct relative namespace calls and shorthand references are supported. Changes to indexed classes and enums lead to callable consumers or open questions. Direct method replay, renamed exports, re-exports, wrappers, path mappings, dynamic dispatch and namesakes can hide or misattribute calls. The loader supports a subset of relative imports and does not reproduce an arbitrary application's build or runtime. Async flows, callbacks, external I/O and stateful sequences need more work. The control measures observable outputs only. Matching samples cannot establish equivalence or performance.

## Bootstrap a specification

```sh
ax bootstrap --out candidate-spec.md
ax bootstrap --report examples/results/round.json --out round-question.md
ax verify --json
```

Compare [the raw draft](bootstrap/draft.md) with [AX.md](AX.md). The generator uses literal test titles and the first directly called named import. For example, one test calls `mine` to prepare inputs before testing `bindsTo`. The edited spec points to `bindsTo`. Review each suggested link, define the supported domain, assign a durable behavior ID and describe the observable guarantee. Leave questions without evidence open. The report-based draft offers witnesses and questions when there is no suitable test.

For this project, the reviewed marker identifies the edited reference contract. It records an editorial decision in this prototype and carries no external approval. `ax.lock` pins the ID set. `ax verify` checks those IDs, source anchors, unique test links, direct calls and actual passing Node test results. Prose changes still need review. The 15 passing links measure test evidence for that fixed set. No adherence score is inferred for the unannotated projects.

`npm run challenge` plants one hand-selected fault per guarantee in its own repository and runs a complete `ax review` with a stand-in model that is no help. The review must choose the linked test, see it pass before and fail an assertion after, and exit 1. See [the faults](scripts/faults.mjs) and [the results](examples/results/challenges.json). These checks establish sensitivity to those faults only. The next useful evaluation would freeze the input policy and try a held-out mix of fixes and behavior-preserving changes.
