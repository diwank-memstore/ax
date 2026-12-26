# jibe

Coding agents write good code and then forget everything about it. The next one opens your repository as if nobody had been there before, so it can easily undo something that mattered.

`jibe` helps it notice. To jibe with something is to agree with it, and that’s the question it asks about a change. It runs the same calls and the same tests on two versions of a TypeScript project and shows you where they disagree. It can also save a decision that someone has made, so that the next agent hears about it when a change breaks it.

It's a research prototype, and it comes out of [our principles of agent experience](https://diwank-memstore.github.io/ax/), or AX. You can [give the principles to a coding agent](#install-the-principles) in any project.

## An example

Say your shop ships orders of $50 or more for free. An agent tidies up the code, and an order of exactly $50 now pays for shipping. It also deletes the test that covered this, so the two tests that are left both pass.

```console
$ jibe diff main
Changed 1 of 1 sampled exports · 0 unknown · 4/27 comparable inputs differ · 0 inconclusive
  changed             src/shipping.ts#shippingFee   27 attempts
    [50]  0 → 5  [baseline]

$ jibe test main
CHANGED EXPECTATION  test/shipping.test.ts:6  An order of exactly $50 ships free  Expected values to be strictly equal: 5 !== 0
MISSING OR RENAMED CASE  test/shipping.test.ts:6  An order of exactly $50 ships free
Check whether the approved behavior changed or only its example needs replacing.
```

`jibe diff` found the call that gives a different answer. `jibe test` ran the old tests as well as the new ones, so deleting the test didn't hide the change. Neither of them knows which answer you want, so that part is still up to you or the agent. We left some lines out of the output to keep it short.

## A specification you can run

Open the [tic-tac-toe book](https://diwank-memstore.github.io/ax/tic-tac-toe/) and replay the first round. X starts and O wins. The loser starts the rematch, so X goes first again. If you’d simply alternated starters, O would go first. [Try that change in the game](examples/tic-tac-toe/) and see which examples fail.

## Install it

### Install the plugin

The plugin gives Claude Code or Codex the [AX principles](skills/ax/SKILL.md) and a [way to review a patch against your request](skills/slim/SKILL.md). Your coding agent does the review in the current session. You don't need a separate API key.

**Claude Code**

```sh
claude plugin install ax --marketplace diwank-memstore/ax
```

**Codex**

```sh
codex plugin marketplace add diwank-memstore/ax
codex plugin add ax@agent-experience
```

Start a new session in your project. Try `/ax:slim` in Claude Code or `$ax:slim` in Codex, followed by a request like this one.

> Review this branch against main. I asked for a shipping estimate and free shipping on orders of $50 or more. Show me any case where checkout charges the wrong amount and tell me how you checked it.

For the principles, use `/ax:ax` or `$ax:ax` and ask what the next agent would have trouble checking or undoing.

With Node 24 and Git, the plugin can run a snippet or a Node test against both versions. **Only run code you trust.** These checks run without a sandbox. To replay saved TypeScript decisions, [install the full CLI](#install-the-cli). If you ask for a [separate model review](docs/slim.md), `jibe slim --ai` sends the request and eligible changes to OpenAI.

You can also [ask the plugin to check the reviewer’s example](docs/slim.md#check-the-reviewers-example). This optional stop hook uses the OpenAI Decisions API. It stays off unless you start a review with `JIBE_TRY_REVIEW` set.

To try a local checkout of this repository, substitute its path for `diwank-memstore/ax` in the marketplace command.

### Install the principles

The [AX skill](skills/ax/SKILL.md) includes the fifteen principles, examples and guidance on when to ask for a decision. It works offline with projects in any programming language. You can skip the CLI installation below.

From your project directory, run this command and choose your coding agent.

```sh
npx skills add diwank-memstore/ax --skill ax
```

To install by hand, copy the entire [skills/ax](skills/ax/) folder into `.agents/skills/` for Codex or `.claude/skills/` for Claude Code. Keep the `references` folder beside `SKILL.md`.

Try “Use AX to review our last change. What would the next agent have trouble checking or undoing? Show me one example.” You can also [send the guide as a single Markdown file](site/principles.md).

For just the review instructions, run `npx skills add diwank-memstore/ax --skill slim`. The agent can use your project's own checks without the bundled commands.

### Install the CLI

You need Node 24, npm, Git and a POSIX shell.

```sh
git clone https://github.com/diwank-memstore/ax
cd ax
npm ci --ignore-scripts
export PATH="$PWD/bin:$PATH"
```

Then go to your own project and type `jibe`. It lists what changed since your last commit without running any of your code, and suggests what to run next.

**Only run project code you trust.** Commands such as `jibe diff` and `jibe test` run code from both versions without a sandbox. The code can read your files and reach real services.

## Use it

| Command | When to use it |
| --- | --- |
| `jibe` | You want to see what changed and which decisions are saved. |
| `jibe diff main` | You want to know which calls give a different answer than they do on `main`. |
| `jibe test main` | You changed some tests, or you want to know if a new test would have caught the old bug. |
| `jibe try main` | You have a specific input in mind. Write a snippet, and `jibe` compares what it prints on both sides. Give it as a file, as in `jibe try main ../probe.ts`, or on stdin. |
| `jibe answer` | Someone made a decision that the next agent should know about. Use `--mdx` for [one executable example beside the code](docs/loop.md). |
| `jibe ask main` | You want to know which saved decisions a change breaks, and which questions are still open. |
| `jibe view` | You want to [read a spec and explore its map](docs/commands.md#read-a-specification). Add `--run` to check the examples. |
| `jibe slim main --goal "…"` | Preview which changes a [draft review](docs/slim.md) would cover. Add `--ai` to send the request and eligible changes to OpenAI. |
| `jibe review main --goal "…"` | You'd like a model to help choose what to check. This sends code to OpenAI. |

`jibe ask` and `jibe answer --mdx` work offline. Adding `--ai` sends [the example or proposed rule](docs/loop.md#optional-model-checks) to OpenAI. A saved decision always replays locally.

`jibe diff main` compares your files with `main` as it is now, so a teammate's new commits can show up as differences too. `jibe` tells you when that happens. To see only your own changes, use `jibe diff main...`, with the three dots.

If `jibe` finds no difference, that only covers the calls and tests that it ran. The exit code alone won't tell you either. `jibe diff` exits 0 even if the answers differ, and 3 means that evidence was missing or something needs a review. [What each command does](docs/commands.md) has every exit code, and `jibe diff --help` lists the options and examples for one command.

## Read more

| If you want to… | Read |
| --- | --- |
| Make your own project easier for agents to work in | [The principles](https://diwank-memstore.github.io/ax/), or [the full guide](docs/agent-experience.md) with ways to test each one |
| See the evidence for the principles so far | [The afterword](https://diwank-memstore.github.io/ax/evidence.html) and [the tic-tac-toe sessions](docs/continuity.md) |
| Save a decision, or say what's free to change | [Remembering answers](docs/answers.md) |
| Know what `jibe review` sends to OpenAI | [Reviewing a change with OpenAI](docs/review.md) |
| Understand how the comparison works, and what it misses | [How `jibe` compares two versions](docs/how-it-works.md) |
| Interpret the numbers in a report | [How to read a behavioral diff](docs/evaluation.md) |
| See whether `jibe` helped reviewers find a real bug | [Four reviews of one historical regression](docs/review-pilot.md) |
| Compare designing for agents with designing for people | [57 comparisons across 10 traits](docs/ux-to-ax.md), also as [a page you can filter](docs/ux-to-ax.html) if you open it locally |
| Know why we built it this way | [Design decisions](docs/design.md), [laws and maxims](docs/principles.md) and [prior art](docs/research.md) |
| Follow up on an idea that we haven't tried yet | [A proposed trial on Prettier's history](docs/institutional-memory.md) |

## Work on `jibe` itself

Start with [AGENTS.md](AGENTS.md), which has a short checklist for making a change. [SPEC.md](SPEC.md) lists what `jibe` promises to do, and each promise links to its test. Run these before you send a change:

```sh
npm run typecheck
npm test
npm run verify
npm run challenge
```

The last one breaks `jibe` on purpose in fifteen ways and checks that each fault gets caught.

## License

The [MIT license](LICENSE) covers AX's original code, plugins, skills, examples and documentation. Each standalone skill includes a copy.

The license excludes quotations from other authors. The site and reader include [Octicons](site/Octicons-LICENSE.txt), [iA Writer](site/fonts/LICENSE.md), [ChromaType](reader/fonts/ChromaType-LICENSE.txt) and [Inconsolata](reader/fonts/Inconsolata-LICENSE.txt) under their own terms.
