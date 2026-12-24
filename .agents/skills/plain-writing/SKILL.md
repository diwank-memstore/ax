---
name: plain-writing
description: Write or edit the project's principles, MDX specifications, website, README, introductions, error messages and pull request descriptions. Use it before changing that text, or when a reader finds it hard to follow, repetitive or artificial.
---

# Plain writing

Write plainly and precisely. Assume the reader can follow a technical explanation and has never seen this project. Read a few principles on the [site](../../../site/index.html), first with the explanations closed and then with them open.

## What the reader knows

Start with the decision or task the reader has in front of them. Check which facts you picked up from a conversation, another tab, the implementation or an earlier draft. The reader may have opened a link directly to this section.

“Type 5 to take the center” assumes the reader knows how a move works. Try “The board shows a number in each empty square. Type the number and press Enter to play there. For example, 5 takes the center.” Now the reader can also take a corner.

Include a prerequisite where the reader needs it. Link to a longer explanation if it would interrupt the immediate task. When an agent will receive only one section, check exactly what survives that selection.

Use established terms such as “invariant” and “idempotent” when they make an idea easier to identify. Explain the consequence in familiar language. “The import is idempotent. If the connection drops, you can submit the same file again without duplicating any records.”

## Explain the reasoning

Compare three versions of the same advice.

> Code preserves a compromise as faithfully as a goal, and nothing in it tells them apart.

The balanced phrasing draws attention to the sentence. It also leaves the reader to work out what “a compromise” means here.

> Requirements and shortcuts look the same in code, so label the shortcuts.

The shorter version loses the distinction between a hard requirement and a suggestion that happens to have been implemented.

> Hard requirements often sit right next to shortcuts and suggestions in the code, and can look just like them. So make sure to label them as such.

Here is an example comment for the next person who needs to speed up the index build.

```ts
// AX-IMPORTANT: Search must work offline. We rebuild the index at startup
// to ship v1 on time. A saved index is fine if it still works offline.
```

An agent working on startup time can find the constraint by searching for `AX-IMPORTANT`. It also knows which part it can replace. If the constraint changes, update the comment so someone working on the same code later sees the new decision.

- **Keep the connecting words.** “So that you can decide”, “since”, “as long as” and “keep in mind” carry the reasoning. Taking them out to sound crisp leaves a row of separate statements.
- **Read several entries together.** Watch for strings of short sentences, repeated openings, carefully balanced opposites and a tidy moral at the end of every paragraph. Keep a turn of phrase if it helps explain the point.
- **Stop at the useful detail.** The paragraph is done once the reader knows what to do and why.
- **Trust the reader.** Give the constraints and let them decide. This goes for agents too.
- **Think about who else is there.** Other agents may be working on the same thing now or later.
- **Cut repetition.** Keep the detail that lets a reader make a decision, even if it takes another sentence. A list item seldom needs more than two or three sentences.

State the advice directly. Keep qualifications that affect its truth or scope. “Only for card refunds” changes what the reader is allowed to do. “Probably worth considering” rarely helps.

## Sentences to avoid

These are word for word from another model's draft of the same page. The ideas are fine, and several of its titles and examples made it onto the site. If one of your sentences would fit in this table, rewrite it.

| Sentence | What gives it away |
| --- | --- |
| Every living codebase carries two histories. | It opens with a riddle. Say what the page is about. |
| An agent can spend all Tuesday refactoring your project and open it on Wednesday morning as a complete stranger. | The weekdays and the stranger are there for drama. |
| Nothing in the repository was broken; the context was simply absent. | It's a balanced pair, and it says “the agent didn't know” in a grander way. |
| Prose warnings decay or go unread; executable assertions hold the line automatically. | Another balanced pair. Warnings don't decay, and tests don't hold a line. |
| Unusual workarounds without context paralyze future sessions: cautious agents preserve obsolete hacks forever, while bold ones rip out essential guards. | It invents two characters so that the halves can mirror each other. |
| Half-reverted experiments—stray helper functions, mutated test fixtures, lingering schema tweaks—poison future sessions that mistake leftover scaffolding for intentional design. | Three examples with matching adjectives sit between dashes, and then something gets poisoned. |
| Without a record of rejected paths, tomorrow’s agent will march straight back into the same trap. | It's a small action scene. “The next agent may try it again” is enough. |
| Preserving clean diagnostic helpers turns one session’s effort into permanent leverage for every session that follows. | It sells the idea instead of saying what to do with the script. |
| Whenever a bug, edge case, or misinterpretation is uncovered, encode the lesson directly into the test suite so the project’s floor only moves upward. | The advice is fine until the metaphor at the end. |
| A tool that fails to execute its checks and prints "No errors found" states a literal truth that produces a false conclusion. | “Literal truth” and “false conclusion” are paired for effect. Say that the report is misleading. |

## The shape of a principle

| Part | What it does |
| --- | --- |
| Title | Name the property or mechanism so someone can refer to it in a review. “Provenance of Authority” works. Prefer a direct instruction such as “Write Discriminating Tests” when it is clearer. “Pick a test a wrong answer fails” makes the reader decode ordinary words. |
| Claim | State a general property and where it holds. For instance, “An approval applies only to the cases the decision covered.” A reader should be able to apply it outside the original project. |
| In practice | Give one short example a reader can use. Show the actual comment, input, output or reviewer question. For example, “Approved by the payments lead for card refunds only. Ask before applying this to store credit.” |
| Explanation | Add the circumstances that make the distinction matter. Show how two reasonable interpretations produce different outcomes, who would be affected or when to reconsider the decision. |

The first three show while the row is closed, so they have to make sense without the paragraph.

Leave qualifier tags such as “untested” off the principle. Keep the experiment, including how to challenge the claim and what the evidence leaves open, in [the afterword](../../../site/evidence.html). The tool has [its own page](../../../site/ax.html).

## Writing a specification

Depth tells you which part of the system the reader is looking at. At each depth, give each view a distinct purpose. Preserve the document's existing format.

| View | What the reader should learn |
| --- | --- |
| What | Who is involved, what they can do, the default behavior and when it changes. Explain terms and input conventions before using them. |
| In practice | Show a case in which a plausible alternative would give a different answer. Use names when roles change. “Alice plays X and starts. Bob wins as O. Under the default rule Alice starts again.” Alternating starters would give Bob the first move. |
| Why | Explain the choice using a documented reason or a consequence the reader can check. If a game checks for a full board before checking for a win, it can miscount a last-move win as a draw. |
| How | Explain the implementation detail someone changing the code needs to know. For example, a drawn result alone cannot tell the rematch function who went second. That is why the function also takes the original starter. |
| Evidence | Point to an executable case, trace, test or source. State what it establishes and which decisions it leaves open. |

When the author’s reason is missing, describe the observable consequence. The rule that the loser starts a rematch tells us who plays next. It cannot tell us whether the author meant to compensate for a first-move advantage. If that distinction affects a change, record the question for the person who can answer it.

Check the rendered views. A paragraph under “Why” can rely on a claim that stays visible, but a link to “the test below” fails if the test only appears under “How”. Avoid repeating the rule to fill a tab. For example, if “What” says the player can try again after a typing error, explain what would happen if the game passed the turn to the other player instead.

When editing an existing `AX.mdx`, leave component boundaries intact. In the book renderer, `<Why>` and `<How>` contain prose. A `<Code />` or `<Tests />` block already appears under How. Keep it outside the prose tags. A trace or decision table belongs beside the behavior it illustrates. Preserve anchors, approved examples and executable inputs. Build the book and compare the rendered checks with the previous build.

## The introduction

Start from something the reader understands and name the subject early. For AX, the reader may know how developers learn a new codebase. Explain what changes when a coding agent arrives without the earlier discussion. A concrete example can do this in a paragraph. Skip the extended analogy, the account of how you wrote the page and the promises about what follows.

## Keep the facts exact

Give advice directly. When reporting what happened, preserve the limits of the evidence, including failed attempts.

- Check every story and number against its source. The tic-tac-toe ones are in [docs/continuity.md](../../../docs/continuity.md).
- Don't let a verb add something. We once wrote that an agent used a rule “silently”. The record only shows that it didn't ask.
- Check what an example says about a real tool. We described `git diff main` wrongly in several drafts. It compares with `main` itself, and `git diff main...` starts from where the branch split off.
- Examples under “In practice” are illustrations, so don't write them as if they happened to us.

## Work from the owner's words

If the owner writes something rough, edit it lightly. Fix facts, ambiguity and repetition, and leave their connecting words alone. If you change the meaning, say so. When you replace text they've already approved, show them the old and new versions.

If they say a draft sounds off, ask which sentence stops sounding right first. Their rewrite of one paragraph is worth more than a new rule in this file.

## Use short steps for instructions

For install steps, warnings and tables, put one action in each sentence and start with the verb. If something has to happen first, say it first. In a warning, give the reason and then the instruction.

## If you're editing the website

Leave each `id` alone so that old links keep working. Titles appear in the page, in the contents and in the afterword's table, so change all three. The [full guide](../../../docs/agent-experience.md) uses the same titles, labels and claims in the same order, and so does the table at the end of [the UX comparison](../../../docs/ux-to-ax.md). The tests check that they match. If you add a principle, add it to all of them and update the counts. The labels, like B3, follow the order of the page, so adding a principle in the middle changes the ones after it. Run `node scripts/site-markdown.mjs` after any change to `site/index.html`, so that the version for agents matches. Then run `node --test test/site.test.ts`.

Run `node scripts/site-check.mjs /tmp/shots` as well. It opens the pages in a browser and tries the clicks and keys. It needs Playwright. Look at the screenshots, because it can't tell you whether a page looks right.

The owner has already decided some things about how it looks. Ask before you change these:

- Horizontal rules separate the sections.
- There's no text cursor, because you can't type on the page.
- Each row invites you to open it. An open one looks clearly different from the rest, and clicking outside closes it.
- The contents fold away. They fade when something is open, and show where you are.

## Before you finish

1. Read only what a newcomer sees before opening any details. Can they use the example to handle a slightly different case?
2. Open one section directly. Where possible, give just that view to a fresh reader or agent. Ask a practical question such as “Which part of the index build can you replace?” Keep the intended answer out of the prompt.
3. Compare the answer with the actual requirement. If it required a guess, supply the missing context or identify the unresolved decision.
4. Read the entries in sequence for rhythm and repetition. Check facts, examples and links against their sources.
