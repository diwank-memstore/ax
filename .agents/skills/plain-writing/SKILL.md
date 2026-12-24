---
name: plain-writing
description: Write or edit text that newcomers to this project read, such as the website in site/, the README, introductions, error messages and pull request descriptions. Use it before changing that text, or when someone says it reads like AI, is hard to follow or doesn't say what it's about.
---

# Plain writing

The first version of our website opened with an example and never said what it was about. One of its headings was “Epistemic independence”. The owner said it read like AI slop and asked for simple, gentle, friendly prose. This is what we learned from fixing it.

The owner asked for four things: explain what it's about first, follow Paul Graham's advice on writing, use ASD-STE100 where it reads better, and keep future edits consistent. The details below are our working notes. Change them when you learn something better.

## Say what it's about first

Assume the reader has never heard of this project. Tell them, in this order:

1. What's going on, in words they already know.
2. What goes wrong. One true story works better than a general claim.
3. What this page has in it, and who it's for.
4. How sure we are.
5. What they can do next.

The introduction in [site/index.html](../../../site/index.html) is the example to follow. If you can't get started, explain the thing to a friend and write down what you said.

If you're short of space, keep the problem and the story, and shorten the rest. On a page inside `docs/`, one short paragraph about the project is enough. Then get to what that page is for.

If you're only changing the introduction, read on into the next section. Explain any word there that the reader won't know yet. If the rest of the page still sounds different, tell the person you're working for.

## Write the way you talk

Read each sentence and ask whether you'd say it to a friend. If you wouldn't, write what you'd say instead.

Use ordinary words. If you need a technical term, explain it the first time. If a sentence runs past about 25 words, see if it's really two. Then cut whatever the reader wouldn't miss.

A page title should say what the page is about. Inside the page, make each heading a plain sentence that's useful by itself. Someone who reads only the headings should still learn something.

| Old heading | New heading |
| --- | --- |
| Disclosure | Put the bad news in the summary |
| Epistemic independence | Get second opinions separately |
| Locality of uncertainty | Only pause what has to wait |

The formal names still matter, because the [full guide](../../../docs/agent-experience.md) uses them. Put them in a note at the end with a link.

## Use short steps for instructions

ASD-STE100 is a set of rules for writing maintenance manuals. We borrow from it for checks, install steps, warnings and tables. It sounds stiff in introductions and stories, so leave those conversational. We also keep contractions, which it doesn't allow.

- Put one action in each sentence, and start with the verb.
- If something has to happen first, say it first. “Before it runs the command, ask which changes it expects to see.”
- Use one word for each thing. The website had “rule” and “promise” for the same idea, and now it's always “rule”.
- In a warning, give the reason and then the instruction. “`ax` runs the code in both versions, and there's no sandbox. Only use it on code you trust.”
- End with something the reader can type or do.

## Take out the AI habits

These are all from our first version.

| Before | What's wrong | After |
| --- | --- | --- |
| An agent can visit the same repository a hundred times and arrive each time as a stranger. | It sounds deep, and nobody talks like that. | An agent can work on your project all day, and tomorrow it will be seeing it for the first time. |
| **Try it.** Take away the tutorial. Do new agents still find the check that matters, and how long does it take them? | The same bold label was on all sixteen. | To check this, hide the tutorial and give a few new agents a task. See how many run the check that matters, and how long it takes them. |
| A handoff carries one unfinished task. Persistence keeps a lesson for every task after it. | It's a slogan made of our own jargon. | A note is fine for one unfinished job. Do this for the things you want to stay fixed. |

Look for these as well:

- “It's not X, it's Y” when nobody said X.
- A short last line that repeats the paragraph.
- Three things in a list because three sounds good.
- Dashes holding sentences together.

## Keep the facts exact

Friendly text can still be wrong. Our rewrite said an agent used an old rule “without mentioning it”. The record only shows that it didn't ask, so we changed it to that.

- Check every story and number against its source. The tic-tac-toe ones are in [docs/continuity.md](../../../docs/continuity.md).
- Say how strong the evidence is. “We only tried this once, so it could have been luck.”
- Copy requests and command output exactly.
- If you don't have a real example, say it's made up, or start it with “suppose”.

## If you're editing the website

Each suggestion has a title, one or two sentences of advice, an example, and a paragraph that starts “To check this,”. It ends with a note that says whether we've tested it and what the guide calls it. Leave the `id` alone so old links keep working.

Titles appear on the page and in the contents. Change both, then run `node --test test/site.test.ts`. If you add a suggestion, add an entry for it to the full guide too, and update the places that say how many there are.

Then run `node scripts/site-check.mjs /tmp/shots`. It opens the page in a browser, tries the clicks and keys, and checks that it still works with JavaScript turned off. It needs Playwright. Look at the screenshots it leaves in `/tmp/shots`, because it can't tell you whether the page looks right.

The owner has already decided some things about how it looks. Ask before you change these:

- Horizontal rules separate the sections.
- There's no text cursor, because you can't type on the page.
- Each row invites you to open it. An open one looks clearly different from the rest, and clicking outside closes it.
- The contents fold away. They fade when something is open, and show where you are.

## Before you finish

1. Read it all out loud. Fix every place where you stumble.
2. Read only the headings, in order. See if they make sense without the text.
3. Check each fact against its source again.
4. Give the introduction to someone who hasn't seen the project, or to a new agent. Ask what it's about. If they can't tell you, rewrite it. If there's nobody to ask, say that you skipped this step.

Paul Graham's essays are short and worth reading first: [Write Like You Talk](https://paulgraham.com/talk.html), [Write Simply](https://paulgraham.com/simply.html), [Writing, Briefly](https://paulgraham.com/writing44.html) and [How to Write Usefully](https://paulgraham.com/useful.html).
