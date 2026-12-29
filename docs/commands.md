# What each command does

The [README](../README.md) has the short version. This page has the exact behavior, including exit codes and what counts as evidence.

## Get help

Run `jibe --help` to see the commands, and `jibe diff --help` for the options and examples of one command. `jibe help diff` does the same. `jibe --version` prints the version.

If `jibe` can't use what you typed, it says why in a line or two, suggests what to type next and exits 2. It checks the Git ref and the `--out` and `--html` paths before it does anything else, so a wrong folder won't cost you a long run or a paid model call. Create the folder for a report first. Only `jibe view` creates its own.

If a request to OpenAI fails, `jibe` gives the reason, such as a rejected key, a rate limit, a spending limit or a timeout. It leaves out OpenAI's reply, because that can contain part of your key. With `jibe review --agent`, you see the error from Codex with the key removed. `jibe slim`, `jibe answer` and `jibe review` exit 3 after a failed request. So does `jibe ask`, unless a decision is broken and it exits 1. If you haven't set a key, `jibe review` exits 2.

While something slow runs, `jibe` shows what it's doing on one line of the terminal and removes that line when the result is ready. Nothing extra goes to a pipe, a log or an agent.

## If you used `ax` before

The tool used to be called `ax`. That name now belongs to the principles, the plugin and this repository. `jibe` doesn't read the old files, so rename them before you rely on a saved decision.

| Before | Now |
| --- | --- |
| `ax diff main` | `jibe diff main` |
| `cart.ax.mdx`, with ` ```ax ` around each call | `cart.decisions.mdx`, with ` ```decision ` around each call |
| `ax.answers.jsonl` | `decisions.jsonl` |
| `AX.mdx` | `SPEC.mdx` |
| `AX.md`, `ax.lock` and `<!-- ax:reviewed -->` | `SPEC.md`, `spec.lock` and `<!-- spec:reviewed -->` |
| `.ax/book` and `ax-book.json` | `.jibe/book` and `jibe-book.json` |
| `AX_TRY_REVIEW` and `AX_CODEX` | `JIBE_TRY_REVIEW` and `JIBE_CODEX` |

## Keep one decision beside the code

After `jibe diff main`, use `jibe ask main` to see the open calls. An authorized reviewer can record one with `jibe answer RULE --mdx --expr CALL --want JSON --by NAME --source WHERE`. Run `jibe ask main` again to check it. If the function or file isn't there and a similar name is, `jibe answer` takes it for a typing mistake and saves nothing. You can still record a decision before you write its function, and `jibe` notes that nothing checks it yet. Adding `--ai` to either the question or the write sends the example to OpenAI. See [what leaves the checkout and how to run offline](loop.md#optional-model-checks).

## Verify a reviewed specification

Run `jibe verify` in a trusted repository with a reviewed `SPEC.md` and a `spec.lock` that lists its guarantee IDs. It checks the source anchors and runs the linked Node tests. If you need a starting point for a spec, run `jibe bootstrap --out candidate-spec.md` to draft one from the checkout’s tests. Review the proposed behavior and its links before adding a guarantee. See [how to go from a draft to a reviewed rule](how-it-works.md#bootstrap-a-specification).

## Read a specification

Run `jibe view` in a project with a `SPEC.mdx` file or a saved `*.decisions.mdx` decision. Open `.jibe/book/index.html` in a browser. The book works offline. Without `--run`, the reader builds the pages without executing project code.

Try it in this repository. The book picks up [the decision about production code](../src/paths.decisions.mdx) on its own. To give the decision some context, you could put this in `SPEC.mdx` at the root.

```mdx
# Change Detection

## Production Files

Changes to the code that checks the specification count as production changes.

<Why>Skipping this module would hide changes to the implementation of jibe verify.</Why>

<Decisions src="src/paths.decisions.mdx" />
```

Ordinary Markdown is enough. Start with one title and use consecutive heading levels. The **Map** follows those headings. Select a chevron to fold a branch, or a title to read it. A failed check or missing result opens the relevant branches and stays visible if you close them.

A heading normally determines its link. When renaming a section, keep the old link with `## [Production Code](#production-files)`. The book can then treat the rename as a text edit.

### Several books in one repository

Each folder with a `SPEC.mdx` starts a separate book. Run `jibe view` from the book’s folder. A parent book leaves out its nested books. The [two-player game](../examples/tic-tac-toe/) is one such example.

In a decision file, use paths relative to the nearest enclosing `SPEC.mdx`, or the repository root if there is none. Repository commands such as `jibe ask` still check all the books. Give `jibe answer --mdx` a repository-relative call and it writes the local path. Moving a book boundary can change what a path refers to, so check existing calls when you add or remove a `SPEC.mdx`.

### Optional details

- `<Why>` and `<How>` contain explanations. `<Question>` marks an open decision.
- `<Decisions src="src/paths.decisions.mdx" />` shows the executable examples as a table. Files you leave out appear at the end.
- `<Code src="src/paths.ts#production" />` includes a declaration. To include a range, use `#L10-L16`.
- `<Tests file="test/example.test.ts" name="Exact test title" />` selects one result from a Node test file. Omit `name` to show them all. The whole file runs in either case.
- `<Trace>` shows how a sequence of inputs changes a grid. The initializer takes no arguments. The step function takes the previous state and one input. Both return JSON data. Only the named grid and the final fields in `expect` are recorded from the state.

```mdx
<Trace start="board.ts#empty" step="board.ts#play" inputs='[1,2]' grid="cells" columns="3" expect='{"turn":"X"}'>

After two moves, X plays again.

</Trace>
```

Use quoted attributes. The reader rejects imports, JavaScript expressions and unknown elements.

### Checks and history

Only use `jibe view --run` in a trusted project. It replays decisions and traces and runs the named test files. A failure exits 1. Missing evidence without a failure exits 3. Use `--json` for the counts and output path. A book with no checks has nothing to verify.

Add `--include-source` to include the declarations the reader can resolve from traces and decisions. Explicit `<Code />` excerpts are always included. Check the original MDX, code and recorded observations before sharing a book.

The book goes to `.jibe/book`, which Git ignores. Use `--out folder` to choose another folder. Keep its `jibe-book.json` to continue the build history. **Changes** distinguishes text, rules, code, references, test selections and results. It compares results only when both builds ran the checks.

Open **•••** beside a heading to propose a change. The book flags dependent details for review. Editing the implementation leaves the stated rule alone. Mark a copyedit **Wording only** to leave dependent details alone too. Drafts and judgments about meaning stay in your browser. Export drafts from **Changes** to share them. Saving a draft never changes the code or approves a rule.

## Compare two versions

In the project you want to inspect, run **`jibe`**. It lists changes and recorded decisions against HEAD without executing the project. Try `jibe --base main` for a branch. In a trusted checkout, `jibe --run` compares calls and replays decisions, including those on unchanged exports. It shows gaps and suggests a next check. For tests that use Node's own test runner, run `jibe test HEAD`. See [how to record an exact outcome or a proposed property](answers.md).

**Only use trusted code.** Diff executes code from both revisions. The limited loader and worker timeouts are for repeatability. They do not provide a security boundary. Verification runs local tests. The optional native comparison imports upstream code directly. Review saved inputs and source references before sharing a report.

From the root of a trusted Git checkout with a `main` ref, try these commands. The target needs no annotations or configuration. The tool does not install target dependencies.

```sh
jibe diff main
jibe diff main --literal
jibe diff main --blind
jibe diff main --out ../evidence.json --html ../review.html
jibe holes main
jibe bootstrap --report ../evidence.json --out ../questions.md
```

By default, `jibe diff` tries calls found in the base revision, variations generated from those calls and examples found only in the checkout. Use `--literal` for the original base calls alone. Use `--blind` for the base calls and their variations.

`jibe diff main` compares your checkout, including local changes, with `main` as it is now. If your local `main` ref contains commits your branch lacks, differences can include work from those commits. `jibe` says when that happens and names the files. To see only your own changes, use `jibe diff main...`.

`main...` stands for the commit where your work last split from `main`, as it does in `git diff`. It still includes your uncommitted changes. It works in every command that takes a ref, such as `jibe test main...`, and with `jibe --base main...`. If the two share no commit, as in a shallow clone, `jibe` stops and exits 2. It doesn't take a range such as `main..work`, because it always compares with your checkout.

`jibe diff` exits 0 if it compared at least one call, even if the answers differ. It exits 3 if something changed and it couldn't compare any call, because that isn't a pass. Changes to tests, Markdown and plain text don't count. It also exits 3 if it couldn't check a saved decision. A decision that no longer holds still exits 1, and a mistyped command exits 2.

If `jibe diff` can't compare a function, it gives the reason. It may be async, read a file, or never be called with plain values in your tests or code. The result ends with a short probe for one of those functions that you can save and run with [`jibe try`](#ask-your-own-question). “Only in your checkout” means the old version answered and yours didn't, for example because your change added a loop that never ends.

Write reports outside the checkout, as in these examples. A new file inside it counts as part of your change the next time you compare, and `jibe` says so when it writes one there. An option that a command doesn't use is a usage error.

Add `--json` for machine output. `jibe holes` returns a JSON list of open items. Use `jibe report A.json B.json --html review.html` to combine saved reports without replay.

## Ask your own question

`jibe diff` finds its own inputs. If you made the change, you often know a better one. `jibe try` runs one probe against two copies of the repository and compares what it prints. Say what you expect before you see the answer.

```sh
jibe try main --expect same <<'EOF'
import { parse } from './src/api.ts'
console.log(parse(' 1'), parse('1 '))
EOF
```

You can also keep the probe in a file and run `jibe try main ../probe.ts --expect same`. Save it outside the checkout, or it counts as part of your change.

The probe is an ordinary Node module, so async calls, classes, callbacks and Node built-ins all work. Relative imports resolve from the directory you run it in. If the probe is a file inside the checkout, they resolve from that file. Each run has 20 seconds. Exit codes are 0 when nothing contradicts you, 1 for a surprise, 2 for a usage error and 3 when there is no evidence. `--expect different` also exits 3 if `main` has code that your checkout lacks, since a teammate's change could explain the difference. Use `main...` to compare only your own changes. A probe that fails on both sides, prints nothing, varies between runs or loads the live checkout through a linked package counts as no evidence.

In a probe, `console.log` prints objects, arrays, long strings and buffers in full, where Node would shorten them to text such as `[Object]`. A getter still prints as `[Getter]`, so print the property itself to compare its value.

The comparison covers complete UTF-8 stdout up to 8 MiB per run, with temporary checkout paths normalized. A longer stream or invalid UTF-8 means no evidence, so print only the part you want to compare. The terminal shows a short diff, with an excerpt if the first change would be hidden. Use `--json` for captured output. Stderr is diagnostic only.

**Use trusted probes and tests.** Both run twice per side with the dependencies installed in your checkout. They inherit your environment except for a few variables including `OPENAI_API_KEY`. They can access real services and files.

## Does the regression test catch the old bug?

```sh
jibe test main
jibe test main test/api.test.ts --expect different --out ../tests.json
```

`jibe test` runs the checkout's Node tests against both source trees. It only runs tests written for `node:test`, so it says so if yours use another runner such as Vitest. Use it when examples need setup, helpers or async calls. A test **distinguishes** the change when it fails on a Node assertion against the base and passes against the checkout, twice. The reverse is a **regression**. On [our own earlier fix](evaluation.md#running-the-new-tests-against-the-old-code), this found 13 witnesses where literal call extraction found none.

With no paths, it discovers `*.test.ts`, `*.spec.ts`, `test.ts` (root or test directory) and their JS, ESM and CommonJS equivalents. Use exact file paths to narrow the run. If a test or helper changed, jibe also runs the **baseline suite** against both source trees, twice per side. This preserves the old fixtures even if a new import fails on the base. Identical test trees share one run in each direction. A path can name a deleted test. The JSON report keeps checkout results in `tests` and `summary`, with the separate old suite under `baseline` when rerun.

If `jibe test` doesn't see any test use a changed file, it names the file, because a pass may not cover it. That's common in a repository with more than one language, where a change to a Python worker can sit beside passing TypeScript tests. The exit code stays the same, since a test can use a file in ways that `jibe` can't see. For example, it doesn't follow what a Python program imports, and it doesn't see a server that's already running. The list leaves out tests, prose and hidden files such as `.gitignore`. In the JSON report it's `unloaded`. A file that isn't listed can still be untested, because loading a file doesn't check what changed in it.

An old assertion that previously passed and now fails is a **changed expectation**. Check the behavior before updating its example. A stronger opponent may defeat yesterday’s winning sequence while a different sequence still wins. A missing test name may also signal a rename. The report matches counts by file and suite-qualified name for that hint. It pairs repeat executions within a suite by location and name. Keep helpers under `test/`, `tests/`, `__tests__/`, `spec/` or `specs/`. Files under `fixtures/` and `__fixtures__/` also follow the test suite. Store production data outside those directories. Other files come from each respective revision. No package test script runs.

An assertion failing on both sides or a regression exits 1. A changed expectation, a missing or renamed case, an old assertion failing on both trees or missing evidence exits 3. Gaps include import errors, skipped cases, timeouts, unstable results and empty suites. Usage errors exit 2. Otherwise the exit code is 0 unless `--expect different` lacks a witness or `--expect same` finds one, which exit 1. As with `jibe try`, `--expect different` exits 3 if `main` has code that your checkout lacks. Use `--timeout-ms` to change the 60 second budget per suite run. A pass on both sides only says the test passed twice on each.

In CI, treat exit 3 as a request for review. A recorded decision about a call cannot explain every changed assertion. Check each changed expectation before accepting a new example. A missing comparison can produce the same exit code, so inspect the report.

## Stop a run

Press Ctrl-C to stop `jibe` at any point. It stops the tests, probes and Codex runs it started, removes its temporary copies and ends as interrupted, so a script never reads a result from it. The same happens if another program ends it with the usual `kill`.

`kill -9` gives `jibe` no chance to clean up. It can leave a `jibe-compare-` folder in your temporary folder, which is safe to delete once nothing is running. If your test starts another program, `jibe` doesn't track that program.

## Review a patch against the original request

Run `jibe slim main --goal "Replace the toolbar labels with small PNG icons."` to preview which tracked changes a review would cover. Substitute the original request for the example. The preview runs locally. For a model-assisted review, check which files the preview lists before adding `--ai`. See [what the review sends and how to read the draft](slim.md).

## Let OpenAI help review the change

Use `jibe review` only when you can share code with OpenAI. Set `OPENAI_API_KEY` in your environment. The first command plans a review from short excerpts. The second makes a fresh plan and runs the selected checks on trusted code. The third lets a full model read both revisions and write new probes, which `jibe` reruns itself. It needs the Codex CLI.

```sh
jibe review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars."
jibe review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars." --run --out ../review.json
jibe review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars." --agent
```

The [Decisions integration](review.md) ranks source locations and tests, predicts the intended change and can add `jibe diff` or more tests. The tests closest to each changed file always run. A local regression still fails if the model labels it expected. Read [what each mode sends](review.md#what-this-mode-can-read-and-run) before using `--agent`. Use the individual commands for an offline review or to run an exact plan.
