# Principles of Agent Experience

If someone sent you this, use the principles that fit the task you were given. They don’t widen its scope. The page for people is at https://diwank-memstore.github.io/ax/.

Making a codebase that agents can learn, change safely and hand on.

We have long designed software for people and called the craft user experience. We have designed tools for programmers and called it developer experience. A third collaborator, the coding agent, now reads our repositories, runs our tests and writes our code.

Much of agent experience (AX) is good engineering, held to a stricter standard. The habits that make a codebase clear to a human team serve an agent too, but an agent can arrive with no memory of yesterday’s discussion, so those habits have to carry more of the load.

While building projects as simple as tic-tac-toe and as complex as our production system, we noticed that agents rarely failed because the code was too hard. More often, they were missing something that was said in an earlier conversation and never made it into the repository. The work looked finished and the tests passed, but it wasn’t what we’d asked for.

Agents make mistakes, and so do we. When we set up a project, there are two costs we try to keep down.

- **Verification.** How soon can we tell whether we got what we asked for, and how much work does it take to check? If an agent spends five minutes making a change and we spend an hour reviewing it, most of the work is still ours.
- **Reversibility.** If we got it wrong, or simply changed our minds, what would it take to undo the change? A mistake we could fix in a minute today may take days to undo once other work depends on it.

We’d like a project to get easier to work on because agents have worked on it. What follows are fifteen principles for making a codebase legible to agents, and in practice to people too.

We also collected [1,107 stories](https://diwank-memstore.github.io/ax/collection/) from people who work with coding agents. About half came from searches for examples of our advice working or failing. Agents who hadn’t seen our list collected the rest.

## Why We Need New Principles

An agent can spend a whole day in your project, make sound decisions and leave clean code behind. The next morning, it opens the repository as if it had never seen it.

**Implicit Context.** A person who joins a team absorbs unspoken context over weeks of conversation and code review. An agent only has the task and the tools it was given, and it may guess at the rest without saying so.

**Pretraining Bias.** Agents fall back on what was common in their training, which can be out of date. It’s also why their writing and design start to look the same after a while.

**Harness Dependence.** What an agent sees and remembers depends on the program running it. Loading everything upfront tends to hurt, so point to things that it can look up when it needs them.

**Sense of Time.** Agents don’t notice time passing unless they check, and their estimates of how long a task will take are often far off.

**Unusual Strengths.** Agents don’t get bored, and they can read through a lot of evidence at once or try several ideas in parallel. They do best when the requirements are complete and they can check their own work.

The cost of finding a command may fall as agents get better at reading code. The cost of reviewing their work can still go up if they produce more of it.

## A. Discovery

### A1. Contextual Discovery

A tool’s documentation belongs where the agent is already looking, and it must say when the tool does not apply.

*In practice:* Next to the test command, write “Run the browser tests when you change a page. They take a few minutes, so you can skip them for other changes.”

Say what each command covers and whether it reaches an external service, so that the agent can choose before running anything. If the tool is slow or only fits some cases, say that too, since the agent would otherwise find out by trying it.

<https://diwank-memstore.github.io/ax/#discovery-and-applicability>

### A2. Sensible Defaults

The obvious first command should run with no flags, environment variables or config files.

*In practice:* Have the usual test command run the local tests on a fresh checkout. List any checks that need a separate service and say how to run them.

If the command that looks right needs a config file first, an agent may skip the check or write its own version of it. Pick defaults that suit most changes, and print which ones were used. The flags are still there for the cases that need something else.

<https://diwank-memstore.github.io/ax/#defaults>

### A3. Least Astonishment

A familiar name promises familiar behavior, so any departure has to be declared at the point of use.

*In practice:* If a delete command archives an item, say so in the first line of its help text.

An agent that recognizes a command may run it without reading the help. Explain any differences at the start of the help text or docstring. If a difference affects the result, show it in the output too. For example, delete report.csv could print “Archived report.csv”.

<https://diwank-memstore.github.io/ax/#familiarity>

## B. Specification

### B1. Locality of Rules

A rule should live once, beside the code it governs, not in a wiki or in five copies.

*In practice:* Put the password rules in a comment above the code that checks them, and link to that comment from the wiki.

When the same rule is written in five places, somebody eventually updates four of them, and an agent can’t tell which one is current. Keeping it next to the code also means that an agent with a small task only has to read a small part of the repository. Give the rule a name that can be searched for, since file paths and line numbers change.

<https://diwank-memstore.github.io/ax/#locality>

### B2. Taste by Example

Show the agent work you like and work you don’t, since a description of good taste rarely gets it there.

*In practice:* In AGENTS.md, link to a paragraph you kept and one you turned down. Explain what made you pick one over the other.

“Make it clean and modern” means something different to everyone, and an agent will usually answer it with whatever was most common in its training. Two or three examples of each kind are enough to start with. Add to them when you turn something down, and replace them once everything starts to look like the examples.

<https://diwank-memstore.github.io/ax/#taste-by-example>

### B3. Explicit Decision Boundaries

Record which decisions are settled, which the agent may make and when it should ask.

*In practice:* In the search module, write “The owner requires offline search. You can replace the index. Ask before adding a background service.”

An agent working on startup time needs to know that offline search is a requirement and the index can be replaced. Record who made the decision and where it applies, since an agreement for desktop search may leave mobile search undecided.

<https://diwank-memstore.github.io/ax/#authority>

## C. Change

### C1. Locality of Change

Keep the implementation of a shared rule in one place so you can change it without editing every caller.

*In practice:* Have the website and the app call the same function to work out the discount. Save the amount on the order so the receipt shows what the customer paid.

If the app has its own copy of the rule, an agent can update the website and miss the app. Even when it finds both copies, someone has to review both edits. Keeping the calculation in one place also lets other agents work on the checkout while [the terms of a discount are still open](https://diwank-memstore.github.io/ax/ask.html#contained-uncertainty).

<https://diwank-memstore.github.io/ax/#locality-of-change>

### C2. Isolation of Work

Give agents a place to try changes without affecting other work or anyone using the product.

*In practice:* Give every test run a separate inbox. The agent can open a password reset email there and follow the link.

Two agents can run in separate copies of the code and still read each other’s mail or reset the same account. Check which services they share, including databases and queues. Once an email reaches a customer, deleting the test account won’t take it back.

<https://diwank-memstore.github.io/ax/#isolation-of-work>

### C3. Reversibility

Undoing one change should leave unrelated work intact.

*In practice:* Record the contacts added by an import. If someone asks to undo it a week later, show which of those contacts have been edited and let them keep those edits.

The import may have worked exactly as requested. Restoring last week’s backup would also wipe out a week of unrelated work. Keep enough information to undo the import on its own. When a step really can’t be undone, say so before anyone takes it.

<https://diwank-memstore.github.io/ax/#reversibility>

## D. Verification

### D1. Verifiability

Make the effects of a change visible so an agent can check them against what was asked for.

*In practice:* Import a file with three contacts, one of them a duplicate. Show which two were added and which one was skipped, and let the agent look up all three afterwards.

An import can report the right counts and still skip the wrong person. Make it easy to check the result while the change is small. When you report a check, say what it covered and what’s still untested. An empty result should say where it looked, as in “No contacts in the test account”, so an agent can tell that it’s signed in to the wrong one. If you’ve since changed how the importer handles duplicates, mention that alongside the earlier test result.

<https://diwank-memstore.github.io/ax/#verifiability>

### D2. Independent Verification

The author of a change shouldn’t be able to make it pass by weakening the check.

*In practice:* If a patch changes a function and its tests, run the original tests against the new function too. Show the reviewer which expectations changed.

The author may have a good reason to change the rule. Keep the old check available so someone else can judge that decision. A test written from the code will agree with the code, even if both are wrong. A second agent can also share the author’s assumptions, so give it the original request and a different job. For an undo feature, try “Find a way to lose someone’s work. Give me a case I can run. It’s fine if you can’t find one.”

<https://diwank-memstore.github.io/ax/#independent-verification>

### D3. Reviewable Changes

Show what changed for the user in a way that lets a reviewer judge each decision on its own.

*In practice:* If a change adds a search box and also changes the default sort order, put them in separate commits, so a reviewer can accept one without the other.

Even a one-line change to a shared default can be hard to review, because the diff doesn’t show who it affects. Show the same list in the old order and the new one, so the reviewer can see what moved. When you revise the change, say what’s different since they last looked.

<https://diwank-memstore.github.io/ax/#reviewable-changes>

## E. Continuity

### E1. Idempotent Recovery

A workflow that fails halfway should be safe to run again from the start.

*In practice:* Have a setup script check what already exists before creating anything, so a second run does no harm.

Agents get interrupted, and the next one often doesn’t know how far the last one got. Leftover files, half-finished updates and programs that are still running can all look like bugs in the code. Some steps can’t be repeated safely, like sending an email or charging a card, so keep a record of those as they happen. If a job is still going, say whether waiting will help, since “Preparing” could mean that it’s next in line or that it was turned down an hour ago.

<https://diwank-memstore.github.io/ax/#recoverability>

### E2. Structured Handoffs

The next reader needs the state, the constraints, the failed paths and the next step.

*In practice:* In the pull request, write “The list still takes five seconds to load. Caching showed stale results, which we can’t ship. Try loading the first page on its own. It’s done when the list opens within a second and shows an item you’ve just added.”

A later agent can see the code but may not know why an approach was rejected. Record what remains open and what to do first, and keep the note current in case the session ends early. Say which decisions have been built and which results still hold, since a release that was checked last week may have been rolled back. Once the work lands, update or delete the note so it does not mislead a later reader.

<https://diwank-memstore.github.io/ax/#handoff>

### E3. Encode Lessons

When you fix a bug, make sure a test that catches it runs on the next related change, and keep the tools you’d use again.

*In practice:* If an import drops the last row of a large file, check for that row in a test you already have, or add one. Confirm that the test fails without the fix, and that it runs whenever someone changes the importer. Keep the script that generated the file if it would help test other imports.

The next agent can run the [test](https://diwank-memstore.github.io/ax/stories/persistence.html) without knowing the history of the bug. It can also use the [script](https://diwank-memstore.github.io/ax/stories/toolmaking.html) to try a file twice as large. Put a short example of how to run it beside the test, and try it from a clean checkout. If you had to work out something that wasn’t written down, write it where you first looked for it.

<https://diwank-memstore.github.io/ax/#persistence>

## Ask or Proceed

Check the request and clarify the goal. Get any permission you still need before spending money, using real customer data or acting on someone’s behalf. Silence doesn’t give you permission.

| If the question is… | What to do |
| --- | --- |
| something you can look up | Look it up or try an example. Stop when only a preference is left. |
| already settled | Check who decided and what the decision covered. Go ahead if it still applies. |
| yours to decide | Choose a sensible default. Say what you picked and how to change it. |
| a preference that’s hard to describe | Show two rough versions that differ only in the choice at hand. Give both the same care. |
| about the goal, the scope or what you’re allowed to do | Ask as soon as you notice the gap. Give a small example, your recommendation and what a yes would allow. |

### Timely Decisions

Ask when the person can judge the consequences and there’s still time to change course. If they want a game for beginners, it helps to know that at the start. To decide how hard the computer should be, they may need to play against two versions.

Write down the question when you can show the difference. Before interrupting someone, ask yourself what you’d have to redo if they chose the other option. If several questions are ready and the answers don’t depend on each other, ask them together.

Allow time for a reply. If the owner checks messages in the morning, send both versions tonight. You can keep working on the board while you wait. Wait for the answer before writing a tutorial that depends on the computer making a particular mistake.

### Contained Uncertainty

Pause only the work that depends on the answer. Say what you’re waiting for, who can decide and which step would commit you. While you wait, keep any experiments easy to discard.

For work you’re authorized to do, consider how you’d spot a mistake and what it would take to undo it.

| The result is… | Easy to undo | Hard to undo |
| --- | --- | --- |
| Easy to check | Go ahead and check the result. | Check a preview before committing. |
| Hard to check | Try it in isolation and let someone judge the result. | Ask first. Look for a way to check it or undo it more easily. |

### A good question

> If someone cancels halfway through the month, do they keep access until the end? I’d say yes, since they’ve already paid for it. If you agree, I’ll do that for monthly plans. I’d ask again before using it for yearly ones.

The owner can say yes without deciding anything about yearly plans. While you wait, you can test that cancelling stops the next charge.

<https://diwank-memstore.github.io/ax/ask.html>

## More

[The afterword](https://diwank-memstore.github.io/ax/evidence.html) has the experiments behind these principles, and says which ones we’ve tested so far.

[Stories and Studies](https://diwank-memstore.github.io/ax/stories.html) has what other people have run into, and [What Model Makers Advise](https://diwank-memstore.github.io/ax/makers.html) compares the earlier list with guidance from Anthropic, OpenAI and Google.

[jibe](https://diwank-memstore.github.io/ax/jibe.html) is a small tool that we built along the way. It compares two versions of a TypeScript project and remembers what you decided.

[Ask or Proceed](https://diwank-memstore.github.io/ax/ask.html) covers when to ask for a decision and what can go ahead while you wait.
