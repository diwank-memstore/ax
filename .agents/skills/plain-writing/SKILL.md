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
// IMPORTANT: Search must work offline. We rebuild the index at startup
// to ship v1 on time. A saved index is fine if it still works offline.
```

An agent working on startup time can find the constraint by searching for `IMPORTANT`. It also knows which part it can replace. If the constraint changes, update the comment so someone working on the same code later sees the new decision.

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

## Titles and claims

Give a principle or rule a short noun phrase in title case. Name the property, decision or mechanism people will refer to in a review. Then state the rule in a sentence someone could check.

| Title | First sentence |
| --- | --- |
| Contextual Discovery | An agent should find the test command where it looks up how to run the project. |
| Provenance of Authority | An approval applies only to the cases the reviewer considered. |
| Invalid Moves | A rejected move costs no turn. |
| Opening Move | By default, the loser starts the rematch. After a draw, whoever went second starts. |

Read the titles together, as they appear in the map. “Trying Again” could mean a rejected move or a rematch. “Invalid Moves” and “Rematches” tell the reader where to look. Use the vocabulary of the project. “Scorekeeping” is enough.

Keep instructions as instructions. “Run the tests” works as a step in a setup guide.

## The shape of a principle

Follow the title and claim with a short example. Show the comment, input, output or reviewer question someone could use. For **Provenance of Authority**, try “Approved by the payments lead for card refunds only. Ask before applying this to store credit.”

The title, claim and example stay visible when the explanation is closed. Use the explanation for the circumstances that matter, such as when two reasonable interpretations lead to different outcomes or when to reconsider the decision.

Leave qualifier tags such as “untested” off the principle. Keep the experiment, including how to challenge the claim and what the evidence leaves open, in [the afterword](../../../site/evidence.html). The tool has [its own page](../../../site/jibe.html).

## Writing a specification

Start with ordinary Markdown. Each heading names a part of the system. Under it, say what happens, to whom, and under which conditions. A reader following a direct link should know when the rule applies. One sentence can be enough.

Pick an example that distinguishes two plausible rules. If Alice starts as X and Bob wins as O, the loser-starts rule gives Alice the next opening move. Alternating starters would give it to Bob. If Alice had won, both rules would give Bob the first move.

Add detail where it answers a further question.

- Use `<Why>` for a documented reason or a consequence the reader can check. If the game checks for a full board first, it can mistake a ninth-move win for a draw. Leave the author's intent open when you don't know it.
- Use `<How>` for an implementation detail someone changing the code might miss. A draw alone can't tell the game who went second, so the function also needs the previous starter.
- Keep traces and decisions beside the rule they illustrate. The reader derives code references from them. Use `<Code />` for other excerpts and `<Tests />` for the checks. Both stand on their own. Avoid writing the table or test results out again.
- Use `<Question>` for a decision that remains open. Say which case needs an answer.

When you rename a published heading, keep its old link. For instance, `### [Opening Move](#who-goes-first)` keeps earlier links and history together in the book. New headings need only a title.

Read the book with the details closed, then scan the folded map. Open a section directly and check the example against its source. Keep approved cases and executable inputs intact when editing prose. In a trusted checkout, run `jibe view --run` and check **Changes** for any differences in the rules, code or results.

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

## When an existing draft sounds artificial

Try rewriting it with a smaller model at low reasoning effort. The aim is to reduce the repeated turns of phrase that can creep into a draft written by a larger model or at a higher reasoning setting.

1. Check which model is the smallest available locally. If Gemini Helium is available through Antigravity, the author recommends `antigravity --dangerously-skip-permissions --model gemini-helium --effort low`.
2. Split the draft into chunks of roughly one page each, in order. Label them `p1`, `p2`, `p3` and so on. Keep each link, citation and reference definition intact.
3. Give the smaller model this skill and `p1`. Ask it to rewrite the page and preserve all references.
4. Append `p2` to the rewrite and ask the model to rewrite the combined text using this skill. Append `p3` to that result and repeat until you have used every page. Each pass produces the whole draft so far.
5. Compare the final draft with the original to check the meaning and references, including those from the first page.

## Use short steps for instructions

For install steps, warnings and tables, put one action in each sentence and start with the verb. If something has to happen first, say it first. In a warning, give the reason and then the instruction.

## If you're editing the website

Leave each `id` alone so that old links keep working. Titles appear in the page, in the contents and in the afterword's table, so change all three. The [full guide](../../../docs/agent-experience.md) uses the same titles, labels and claims in the same order, and so does the table at the end of [the UX comparison](../../../docs/ux-to-ax.md). The tests check that they match. If you add a principle, add it to all of them and update the counts. The labels, like B3, follow the order of the page, so adding a principle in the middle changes the ones after it. Run `node scripts/site-markdown.mjs` after any change to `site/index.html` or `site/ask.html`, so that the version for agents matches. Then run `node --test test/site.test.ts`.

Run `node scripts/site-check.mjs /tmp/shots` as well. It opens the pages in a browser and tries the clicks and keys. It needs Playwright. Look at the screenshots, because it can't tell you whether a page looks right.

The evidence comes from two files. `site/collection/stories.json` has every story and how it was sorted, and the counts behind the colored marks come from there. `docs/evidence/stories.json` has the words, including the summary in each open row and the stories and studies on each page in `site/stories/`. The stories were judged against the claim recorded there. If you change a principle’s claim, its marks disappear until someone judges the stories again. Run `node scripts/site-evidence.mjs` before generating the Markdown. The script also fills the tables in `site/stories.html` and `site/makers.html` and the rows of the collection, and you write the rest of those pages by hand. The rules for keeping a story are in [How to Read the Evidence](../../../site/reading.html#second-search). Open a page again before you quote it, and leave the story out if you can't. When a cause is only the author's guess, say so.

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
