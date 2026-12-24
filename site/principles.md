# Principles of Agent Experience

If someone sent you this, use the principles that fit the task you were given. They don’t widen its scope. The page for people is at https://diwank-memstore.github.io/ax/.

Making a codebase that agents can learn, change safely and hand on.

We have long designed software for people and called the craft user experience. We have designed tools for programmers and called it developer experience. Now a third collaborator reads our repositories, runs our tests and writes our code: the coding agent.

Much of agent experience (AX) is good engineering, held to a stricter standard. The habits that make a codebase clear to a human team serve an agent too, but an agent arrives with no memory of yesterday, so those habits have to carry more of the load. The rest is new, because agents work differently from people.

While building projects as simple as tic-tac-toe and as complex as our production system, we noticed that agents rarely fail because the code is too hard. More often, they’re missing something that was said in an earlier conversation and never made it into the repository. The work looks finished and the tests pass, but it isn’t what was asked for.

What follows are twenty-three principles for making a codebase legible to agents, and in practice to people too. Together they let an agent navigate, verify and hand off work reliably.

## Why We Need New Principles

An agent can spend a whole day in your project, make sound decisions and leave clean code behind. The next morning, it opens the repository as if it had never seen it.

**Implicit Context.** A person who joins a team absorbs unspoken context over weeks of conversation and code review. An agent only has the task and the tools it was given, and it may guess at the rest without saying so.

**Pretraining Bias.** Agents fall back on what was common in their training, which can be out of date. It’s also why their writing and design start to look the same after a while.

**Harness Dependence.** What an agent sees and remembers depends on the program running it. Loading everything upfront tends to hurt, so point to things that it can look up when it needs them.

**Sense of Time.** Agents don’t notice time passing unless they check, and their estimates of how long a task will take are often far off.

**Unusual Strengths.** Agents don’t get bored, and they can read through a lot of evidence at once or try several ideas in parallel. They do best when the requirements are complete and they can check their own work.

Most of the principles below help with the gaps, and a few are about making good use of the strengths.

## A. Orientation

### A1. Contextual Discovery

A tool’s documentation belongs where the agent is already looking, and it must say when the tool does not apply.

*In practice:* Add a line under the test command like “Integration tests: npm run test:int. Needs Docker. Does nothing unless the UI or an API route changed.”

An agent can only use the commands it finds, and it often settles for the first one that looks relevant. Say what the command covers and whether it reaches an external service, so that the agent can choose before running anything. If the tool is slow or only fits some cases, say that too, since the agent would otherwise find out by trying it.

<https://diwank-memstore.github.io/ax/#discovery-and-applicability>

### A2. Sensible Defaults

The obvious first command should run with no flags, environment variables or config files.

*In practice:* Make npm test or pytest run the whole suite from the root of a fresh clone.

If the command that looks right needs a config file first, an agent may skip the check or write its own version of it. Pick defaults that suit most changes, and print which ones were used. The flags are still there for the cases that need something else.

<https://diwank-memstore.github.io/ax/#defaults>

### A3. Least Astonishment

A familiar name promises familiar behavior, so any departure has to be declared at the point of use.

*In practice:* Add a line to the help text like “Unlike git diff, this includes untracked files.”

Borrowing names from Git, npm or POSIX means that agents already know most of how your tool works. They will also assume the parts that you changed, and they often won’t check the documentation first. Put the difference in the help text or the first line of the docstring, where it gets read before the call.

<https://diwank-memstore.github.io/ax/#familiarity>

### A4. Upfront Limitations

A verdict is only as honest as the caveats printed beside it.

*In practice:* Print “0 failures in 0 checks (42 skipped: database offline)” instead of “All checks passed.”

A report often gets passed along as its first line, so anything that changes the conclusion has to be in that line. Skipped checks, missing coverage and timeouts all count. The full log can go in a file, as long as the summary says where to find it.

<https://diwank-memstore.github.io/ax/#disclosure>

## B. Verification & Governance

### B1. Locality of Rules

A rule should live once, beside the code it governs, not in a wiki or in five copies.

*In practice:* Put the rate limit rule in a comment above the middleware that enforces it, and have the wiki link to that comment.

When the same rule is written in five places, somebody eventually updates four of them, and an agent can’t tell which one is current. Keeping it next to the code also means that an agent with a small task only has to read a small part of the repository. Give the rule a name that can be searched for, since file paths and line numbers change.

<https://diwank-memstore.github.io/ax/#locality>

### B2. Discriminating Tests

Name the most plausible mistake, and write a test that fails on that mistake.

*In practice:* Test a leap year function with 1900 as well as 2024. Code that only checks for division by 4 gets 2024 right and 1900 wrong.

If the right code and the likely mistake both pass, the test hasn’t told you anything yet. Before you write one, think about how someone in a hurry would misread the requirement, and pick an input where that reading gives a different answer. You can confirm it by making the mistake on purpose and watching the test fail.

<https://diwank-memstore.github.io/ax/#discrimination>

### B3. Proxy Gaps

A passing test often measures something smaller than what you actually want, so make sure to write down what it leaves out.

*In practice:* Add a comment above the test like “Checks that search returns results, not that they’re relevant.”

Agents tend to treat passing tests as the goal, and the next one to change this code may make the results worse without any test failing. If it knows about the gap, it can check that part another way or ask you. Update the comment when the tests start covering more.

<https://diwank-memstore.github.io/ax/#proxies>

### B4. Provenance of Authority

A decision without a named author and a stated scope cannot be told apart from a guess.

*In practice:* Write “Approved by the payments lead, 2026-03. Covers card refunds, not store credit.” next to the rule.

An agent that finds a rule with no name on it has to either follow it everywhere or ask you about it again. Knowing who decided, and what they had in mind, helps it notice when a new case falls outside the decision. Anyone can write “approved” in a comment, so link to the discussion or pull request where it happened.

<https://diwank-memstore.github.io/ax/#authority>

### B5. Bounded Latitude

Hard requirements often sit right next to shortcuts and suggestions in the code, and can look just like them. So make sure to label them as such.

*In practice:* Use a comment like “# AX-IMPORTANT: Search must work offline. The index rebuild on every launch can be replaced after v1 ships.” A consistent prefix like “AX-” can be grepped for.

This way, other agents tasked with speeding up startup will know the constraints, and can decide whether to change that behavior based on the project’s goals and current state. Update the label whenever those change, keeping in mind that other agents may be working on the same parts now or in the future.

<https://diwank-memstore.github.io/ax/#latitude>

### B6. Taste by Example

Show the agent work you like and work you don’t, since a description of good taste rarely gets it there.

*In practice:* Keep a short file of sentences you’ve rejected, each with a line on what was wrong, and link to it from AGENTS.md.

“Make it clean and modern” means something different to everyone, and an agent will usually answer it with whatever was most common in its training. Two or three examples of each kind are enough to start with. Add to them when you turn something down, and replace them once everything starts to look like the examples.

<https://diwank-memstore.github.io/ax/#taste-by-example>

### B7. Adversarial Review

Two agents with the same objective share the same blind spots, so give the reviewer a different question.

*In practice:* Ask the reviewer to “find a sequence of requests that makes this cache return stale data” instead of “review this PR for bugs.”

A reviewer who is asked “does this look right?” tends to read the code the way its author did. A more specific question, like “can I accidentally undo someone else’s import?”, sends it looking for cases that the author didn’t think of. Tell it that finding no problem is a fine answer, or it may invent one.

<https://diwank-memstore.github.io/ax/#epistemic-independence>

## C. Execution

### C1. Contained Uncertainty

One open question pauses only the work that depends on it. Everything else proceeds.

*In practice:* If the tax rule for international orders is still with legal, finish domestic checkout and leave a TODO that names who is deciding.

When something is unclear, it’s easy for an agent to stop completely, or to guess and carry on. Ask it to separate the part that depends on the answer, finish the rest, and say what is blocked and who can unblock it. By the time the answer arrives, there should only be a small piece left to do.

<https://diwank-memstore.github.io/ax/#locality-of-uncertainty>

### C2. Batched Checks

Every round trip costs an agent time and context. Group the checks that don’t depend on each other.

*In practice:* Add a line to AGENTS.md like “Run lint, types and tests together, and report all the failures at once.” A single command that runs all three works even better.

An agent that sees every problem before it starts fixing can tell when two failures have the same cause. It should still stop when the next step depends on an answer, especially one that only you can give.

<https://diwank-memstore.github.io/ax/#interaction-economy>

### C3. Resource Budgets

Agents usually can’t tell how much time or money a task is worth to you unless you tell them before they start.

*In practice:* Add a line to the task like “Budget: up to 5 runs, then report what you have.” If the same limit applies to every task, put it in AGENTS.md.

With a limit, an agent can use the whole budget without checking in, and knows when to stop. If it runs out before getting a clear answer, it should say what another run would cost, so that you can decide whether to continue. Keep in mind that other agents may be sharing the same budget.

<https://diwank-memstore.github.io/ax/#budget>

### C4. Independent Verification

The judge of a piece of work should not be the one who wrote it.

*In practice:* Have one agent write the refund logic, and another write its tests from the agreed rule before seeing the code.

When the same agent writes the code and the tests, a misunderstanding can end up in both, and everything passes. Agree on the rule first, so that the second agent has something to check against other than the code. It also has to be able to reject the work, rather than only comment on it.

<https://diwank-memstore.github.io/ax/#independent-verification>

### C5. Test the Seams

Correct parts can still make a wrong whole.

*In practice:* If two services each return a sorted list, add a test that the merged list is still sorted.

Each part can pass its own tests while the code that joins them breaks something they both relied on. This is easy to miss when several agents work in parallel, because none of them sees the whole. Add at least one test that goes through all the parts, and decide who owns it before you split the work.

<https://diwank-memstore.github.io/ax/#composition>

## D. Continuity & Handoff

### D1. Actionable Errors

A failure message should carry its own reproduction: input, expectation, result and command.

*In practice:* Print “parse(' 1') returned 1, expected an error. Rerun: npm test -- parse” instead of “Drift detected.”

Whoever reads the error usually wasn’t there when it happened, and an agent may only get the last few lines of the log. With the details in the message, it can start on the fix instead of finding the problem all over again. If you know the usual cause, add that too.

<https://diwank-memstore.github.io/ax/#actionable-feedback>

### D2. Idempotent Recovery

A workflow that fails halfway should be safe to run again from the start.

*In practice:* Have the seed script clear the test tables before it fills them, so that it still works after an interrupted run.

Agents get interrupted, and the next one often doesn’t know how far the last one got. Leftover data, half-applied migrations and ports still in use can all look like bugs in the code. Some steps can’t be repeated safely, like sending an email or charging a card, so keep a record of those as they happen.

<https://diwank-memstore.github.io/ax/#recoverability>

### D3. Structured Handoffs

The next reader needs the state, the constraints, the failed paths and the next step.

*In practice:* Add a line to the pull request like “Tried streaming, but the proxy buffers anything under 4 KB. Switched to polling.”

The code only shows what you ended up with, so the next agent may well try the approach that you already ruled out. A few lines are enough, as long as they cover what is still open and what to do first. Keep them current while you work, since a session can be cut off at any point. Update or delete the note once the work lands, because agents will follow an old one too.

<https://diwank-memstore.github.io/ax/#handoff>

### D4. Encode Lessons as Regression Tests

Turn every resolved bug or hard-won lesson into an executable check.

*In practice:* After fixing a bug that only appeared around midnight UTC, add a test pinned to 2026-03-08T23:59:59Z.

Notes only help if somebody reads them, while a failing test stops whoever brings the bug back. Say what went wrong in the test’s name or in a comment, so that an agent who runs into it knows why it’s there and doesn’t just delete it. If the lesson doesn’t fit in a test, try a lint rule.

<https://diwank-memstore.github.io/ax/#persistence>

### D5. Reusable Diagnostics

A diagnostic script written once is worth keeping, documented, where the next agent will look.

*In practice:* Commit the script that you used to find orphaned records as scripts/check_orphans.py, with a line at the top about what it does.

Agents write a lot of small scripts to inspect data or reproduce a bug, and most of them disappear with the session. The next agent then writes the same script again, possibly with a new mistake in it. Keep the ones that are likely to be needed again, and delete them when they stop working.

<https://diwank-memstore.github.io/ax/#toolmaking>

### D6. Artifacts as the Record

A decision that survives only in a conversation does not survive.

*In practice:* When you agree on an API change in Slack, update the schema file and put the reason in the pull request.

Agents usually can’t see the chat where something was decided, and people have trouble finding it a month later too. Put the decision in the code, the commit message, a test or an issue, along with the reason and the options that you turned down. The same idea will probably come up again, and the reason is what tells an agent whether it still applies.

<https://diwank-memstore.github.io/ax/#institutional-memory>

### D7. Staleness Checks

Before relying on a saved note or rule, verify what has changed since it was written.

*In practice:* Start the note with “Verified against schema v14, 2026-10. Check again if users.email_verified changes.”

Nothing fails when a note goes out of date, so agents can keep following it long after it stopped being true. Naming the version or file that it depends on gives them something quick to check. The same goes for workarounds and rejected ideas. If a comment says which library bug a workaround is for, anyone can tell when it’s safe to remove.

<https://diwank-memstore.github.io/ax/#reconsideration>

## Ask or Proceed

Agents have to decide this all the time. If they ask too much, you might as well do the work yourself. If they ask too little, you find out later what they assumed. This is how we’d like them to decide.

| If the question is… | What the agent should do |
| --- | --- |
| something it can look up | Look it up, or try an example. Stop when only a preference is left. |
| already settled, by you or by an earlier decision | Check that the reasons still apply. If they do, go ahead within the original scope. |
| easy to change later | Pick something sensible and say what it picked. |
| about the goal, the scope or what it’s allowed to do | Ask one question. Give a small example and a recommendation, and say what a yes would allow. Carry on with any work that doesn’t depend on the answer. |

A good question looks like this:

> When X starts and O wins, who starts the next game? I’d go with X, so that the loser gets the first move. If you say yes, I’ll use that for games between two people. I’d ask again before using it against the computer.

<https://diwank-memstore.github.io/ax/ask.html>

## More

[The afterword](https://diwank-memstore.github.io/ax/evidence.html) has the experiments behind these principles, and says which ones we’ve tested so far.

[ax](https://diwank-memstore.github.io/ax/ax.html) is a small tool that we built along the way. It compares two versions of a TypeScript project and remembers what you decided.

[Ask or Proceed](https://diwank-memstore.github.io/ax/ask.html) is a short table for agents that aren’t sure whether to ask or go ahead.
