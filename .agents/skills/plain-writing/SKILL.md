---
name: plain-writing
description: Write or edit the prose in this project, such as the website in site/, the README, introductions, error messages and pull request descriptions. Use it before changing that text, or when someone says it reads like AI, sounds sing-song, feels mushy or is hard to follow.
---

# Plain writing

This is the voice the project's owner picked, and what we learned while trying to match it. The best examples are the pages in [site/](../../../site/index.html). Read a few rows aloud before you write anything.

The owner gave four instructions to the model whose draft they liked best. Start with these:

1. Give each principle a better title, the way the sciences name theirs.
2. Add a brief, one-line example of how it works in the real world.
3. Leave out qualifier tags like “untested”.
4. Avoid hedging.

Be gentle in the introduction and crisp in the principles.

## Who it's for

Write for someone who thinks like an engineer, whether or not that's their job. You can say “idempotent” or “invariant” when it's the right word, as long as the next line makes it clear.

## Sound like someone passing on how they work

This is the hard part. Most drafts that fail are correct and well organized, and still sound like a machine being profound. Here is one principle in three versions.

> Code preserves a compromise as faithfully as a goal, and nothing in it tells them apart.

Both halves are the same length, so it swings. Code doesn't “preserve” anything “faithfully” either.

> Requirements and shortcuts look the same in code, so label the shortcuts.

This is better, but it's still a verdict. The words that connect the two ideas are gone.

> Hard requirements often sit right next to shortcuts and suggestions in the code, and can look just like them. So make sure to label them as such.

This is the one to aim for. It's close to how the owner wrote it, off the cuff.

- **Keep the connecting words.** “So that you can decide”, “since”, “as long as” and “keep in mind” carry the reasoning. Taking them out to sound crisp leaves a row of separate statements.
- **If you can hear a rhythm, flatten it.** Look for balanced halves, a string of short sentences, and a last line that's there to sound good.
- **Stop at the useful detail.** The paragraph is done once the reader knows what to do and why.
- **Trust the reader.** Give the constraints and let them decide. This goes for agents too.
- **Think about who else is there.** Other agents may be working on the same thing now or later.
- **Subtract at the end.** Write it, then cut words and details until only the meaning is left.

“Often” and “usually” are fine when they say how common something is. Hedging is sounding unsure of your own advice.

A phrase that works once turns into a pattern when you repeat it. “This way,” and “so make sure to” both did. Read the openings of all the paragraphs in a row, and change the ones that match.

## The shape of a principle

| Part | What it does |
| --- | --- |
| Title | Names an idea that the reader can place, in a few words. “Make Proxy Gaps Explicit” works. “Say what the test leaves out” doesn't, because there's nothing to attach it to. |
| Claim | Says something the reader can agree or disagree with, in plainer words than the title. Usually one sentence. |
| In practice | One thing you could go and do today, such as a comment to write or a line for `AGENTS.md`. Show the exact words, and keep the details to what the point needs. |
| Paragraph | Follows on from the example, in about 40 to 65 words. It gives the reason, what to do when things go differently, or who else is affected. It doesn't repeat the claim. |

The first three show while the row is closed, so they have to make sense without the paragraph.

Leave out anything that doesn't help the reader apply the principle. Evidence goes in [the afterword](../../../site/evidence.html), and the tool has [its own page](../../../site/ax.html).

## The introduction

Name the subject in the first two paragraphs, starting from something the reader knows. Then say what goes wrong, give one picture of it, and say what the page has. It can take its time, and it can have a line or two that turns a phrase. The principles shouldn't.

## Believe it, and keep the facts exact

The principles are a manifesto. State them with conviction, and don't stop to say how well each one has been tested. The afterword has the evidence for and against, and it should be as plain about what failed as about what worked.

Being bold about a principle doesn't cover a report of what happened. That has to match the record.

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

Leave each `id` alone so that old links keep working. Titles appear in the page, in the contents and in the afterword's table, so change all three. If you add a principle, add it to the [full guide](../../../docs/agent-experience.md) and update the counts. Then run `node --test test/site.test.ts`.

Run `node scripts/site-check.mjs /tmp/shots` as well. It opens the pages in a browser and tries the clicks and keys. It needs Playwright. Look at the screenshots, because it can't tell you whether a page looks right.

The owner has already decided some things about how it looks. Ask before you change these:

- Horizontal rules separate the sections.
- There's no text cursor, because you can't type on the page.
- Each row invites you to open it. An open one looks clearly different from the rest, and clicking outside closes it.
- The contents fold away. They fade when something is open, and show where you are.

## Before you finish

1. Read it aloud, and flatten whatever sings.
2. Read only the titles and claims, in order.
3. Read only the first few words of each paragraph, and look for a pattern.
4. Check each fact against its source again.
