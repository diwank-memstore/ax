# What each command does

The [README](../README.md) has the short version. This page has the exact behavior, including exit codes and what counts as evidence.

## Keep one decision beside the code

After `ax diff main`, use `ax ask main` to see the open calls. An authorized reviewer can record one with `ax answer RULE --mdx --expr CALL --want JSON --by NAME --source WHERE`. Run `ax ask main` again to check it. Adding `--ai` to either the question or the write sends the example to OpenAI. See [what leaves the checkout and how to run offline](loop.md#optional-model-checks).

## Compare two versions

In the project you want to inspect, run **`ax`**. It lists changes and recorded decisions against HEAD without executing the project. Try `ax --base main` for a branch. In a trusted checkout, `ax --run` compares calls and replays decisions, including those on unchanged exports. It shows gaps and suggests a next check. For tests, run `ax test HEAD`. See [how to record an exact outcome or a proposed property](answers.md).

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

## Ask your own question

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

## Does the regression test catch the old bug?

```sh
ax test main
ax test main test/api.test.ts --expect different --out ../tests.json
```

`ax test` runs the checkout's Node tests against both source trees. Use it when examples need setup, helpers or async calls. A test **distinguishes** the change when it fails on a Node assertion against the base and passes against the checkout, twice. The reverse is a **regression**. On [our own earlier fix](evaluation.md#running-the-new-tests-against-the-old-code), this found 13 witnesses where literal call extraction found none.

With no paths, it discovers `*.test.ts`, `*.spec.ts`, `test.ts` (root or test directory) and their JS, ESM and CommonJS equivalents. Use exact file paths to narrow the run. If a test or helper changed, ax also runs the **baseline suite** against both source trees, twice per side. This preserves the old fixtures even if a new import fails on the base. Identical test trees share one run in each direction. A path can name a deleted test. The JSON report keeps checkout results in `tests` and `summary`, with the separate old suite under `baseline` when rerun.

An old assertion that previously passed and now fails is a **changed expectation**. Check the behavior before updating its example. A stronger opponent may defeat yesterday’s winning sequence while a different sequence still wins. A missing test name may also signal a rename. The report matches counts by file and suite-qualified name for that hint. It pairs repeat executions within a suite by location and name. Keep helpers under `test/`, `tests/`, `__tests__/`, `spec/` or `specs/`. Files under `fixtures/` and `__fixtures__/` also follow the test suite. Store production data outside those directories. Other files come from each respective revision. No package test script runs.

An assertion failing on both sides or a regression exits 1. A changed expectation, a missing or renamed case, an old assertion failing on both trees or missing evidence exits 3. Gaps include import errors, skipped cases, timeouts, unstable results and empty suites. Usage errors exit 2. Otherwise the exit code is 0 unless `--expect different` lacks a witness or `--expect same` finds one, which exit 1. Use `--timeout-ms` to change the 60 second budget per suite run. A pass on both sides only says the test passed twice on each.

In CI, treat exit 3 as a request for review. A recorded decision about a call cannot explain every changed assertion. Check each changed expectation before accepting a new example. A missing comparison can produce the same exit code, so inspect the report.

## Let OpenAI help review the change

Use `ax review` only when you can share code with OpenAI. Set `OPENAI_API_KEY` in your environment. The first command plans a review from short excerpts. The second makes a fresh plan and runs the selected checks on trusted code. The third lets a full model read both revisions and write new probes, which `ax` reruns itself. It needs the Codex CLI.

```sh
ax review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars."
ax review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars." --run --out ../review.json
ax review main --goal "Make shipping free for four items. Keep the three-item fee at five dollars." --agent
```

The [Decisions integration](review.md) ranks source locations and tests, predicts the intended change and can add `ax diff` or more tests. The tests closest to each changed file always run. A local regression still fails if the model labels it expected. Read [what each mode sends](review.md#what-this-mode-can-read-and-run) before using `--agent`. Use the individual commands for an offline review or to run an exact plan.
