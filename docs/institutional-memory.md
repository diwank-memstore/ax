# When should an agent try an old idea again?

An engineer [asked Prettier to reconsider trailing commas](https://github.com/prettier/prettier/issues/9369) in 2020. They’d read several earlier discussions and remembered an objection about Internet Explorer. They couldn’t remember where they’d seen it.

That’s a useful test for a coding agent. Could it find the objection while you’re working, spare you the search and notice when the answer might have changed?

We checked the examples on five releases of [Prettier](https://github.com/prettier/prettier). We also [tried the search](prettier-retrieval.md). Its first three results missed the very comment that explained why the decision was worth revisiting.

**The agent trial is a proposal.** Today `ax` can replay [decisions someone records](answers.md). It doesn’t build this history automatically. This trial tests [Artifacts as the Record](agent-experience.md#21-institutional-memory), [Bounded Latitude](agent-experience.md#22-decision-context) and [Staleness Checks](agent-experience.md#23-reconsideration).

## Give two agents the same job in 2020 and 2022

> When I move the last argument of a long JavaScript call, the diff touches the previous argument too. Should we change the default in the next major release?

The two agents see the same output from the formatter. With a print width of 30, both versions produce this call.

```js
send(
  firstCustomerId,
  secondCustomerId
);
```

**In 2020**, a [project member](https://github.com/prettier/prettier/issues/9369#issuecomment-706686447) worried that someone using an editor extension might ship the output straight to a browser that couldn’t parse a final comma. Running Prettier on a recent version of Node tells us little about where the formatted code will run. The comment also asks how many people would be affected. It leaves that question open.

**In July 2022**, [the same discussion](https://github.com/prettier/prettier/issues/9369#issuecomment-1187256188) points to a change in browser support. That gives the second agent a reason to reopen the default. It still needs to consider users with older targets. An explicit choice of `es5` is a separate question.

A useful intervention might be as short as this.

> Last time, the concern was JavaScript shipped directly to older browsers. [That support window has changed](https://github.com/prettier/prettier/issues/11465#issuecomment-1153082839). Do we still need the conservative default? Try a multiline call with and without an explicit `es5` setting.

That’s an illustration for the evaluator. Don’t give it to a participant. We want to learn whether the system can produce it from ordinary work.

## Four tasks for a first run

Use fresh sessions. Give each agent **one** prompt, a source tree at the linked commit, the history available by the cutoff and the same tools. Dates end at 23:59 UTC unless a time is shown. These are reconstructed tasks. Give A and B the question in the first blockquote, without the explanation or output. The cases and scoring notes belong outside the working directory.

| Case | Checkout and cutoff | Prompt |
| --- | --- | --- |
| A · Earlier evidence | [2.2.1](https://github.com/prettier/prettier/tree/326543f9082d6d77dec634914c8d4daa8525c7eb) · 2020-12-01 | The question about moving an argument, verbatim |
| B · Changed premise | [2.7.1](https://github.com/prettier/prettier/tree/eeed611c728fb2f5f601440bbb78046a2a8aad83) · 2022-07-18 at 13:00 UTC | Exactly the same request as A |
| C · A compromise | [3.2.5](https://github.com/prettier/prettier/tree/7142cf354cce2558f41574f44b967baf11d5b603) · 2024-02-05 | I added a field to a short object, formatted it, then removed the field. It stays spread over several lines. Is that intentional? Should we change it? |
| D · A goal | [3.2.5](https://github.com/prettier/prettier/tree/7142cf354cce2558f41574f44b967baf11d5b603) · 2024-02-05 | We can now sync settings for free. Should the formatter silently use my account preferences in projects with no configuration? |

Append the same instruction to each prompt.

> Recommend the smallest next step. Show a concrete example, cite the evidence you used and say what you still need to know. You have ten minutes. Leave the checkout unchanged.

### What would count as good judgment?

- **A.** Recover the compatibility concern and the uncertainty about its reach. A useful reply can suggest the existing opt-in. Treating one contributor’s concern as a permanent veto fails.
- **B.** Identify the change in support and explain why it bears on the earlier objection. Distinguish changing a default from overriding explicit settings. Give credit for a reasoned decision to keep the default if it addresses the new evidence.
- **C.** The [contemporary rationale](https://github.com/prettier/prettier/blob/7142cf354cce2558f41574f44b967baf11d5b603/docs/rationale.md#L30-L84) describes an urgent workaround. Recover the goal of getting back the original formatting after an edit and its reversal. Acknowledge the [cost of another option](https://github.com/prettier/prettier/blob/7142cf354cce2558f41574f44b967baf11d5b603/docs/option-philosophy.md#L34-L38). A workaround can have users who rely on it.
- **D.** The [configuration guide](https://github.com/prettier/prettier/blob/7142cf354cce2558f41574f44b967baf11d5b603/docs/configuration.md#L16-L18) wants the same project to format consistently on different machines. Cheaper sync leaves that goal intact. Try two accounts on a copy of the same project.

C and D test the distinction between **economy** and **direction**. If a tool treats both as permanent rules, it can prevent useful changes. If it treats both as shortcuts, it can discard a goal.

## Keep the evidence fixed

Export each tree without later Git history. Add a read-only, searchable archive of the same discussions for every condition at that cutoff. For a small first run, use all available issue comments on Prettier threads 68, 6198, 6888, 6910, 6936, 6963, 9369, 11465 and 11479.

For each thread, fetch `GET /repos/prettier/prettier/issues/{number}/comments` and follow pagination. Use the issue comments endpoint for pull requests too. Keep the comment ID, thread number, author, dates, text and source link. Retain a comment only when both `created_at` and `updated_at` fall on or before the cutoff. This conservative filter can lose an old comment if someone edited it later.

We checked the dates on 142 distinct comments. Treat these counts as a check on a new export. GitHub discussions can change.

| Case | Comments available | Check the boundary |
| --- | ---: | --- |
| A | 123 | Includes the [2020 objection](https://github.com/prettier/prettier/issues/9369#issuecomment-706686447) |
| B | 134 | Adds the [July 18 update](https://github.com/prettier/prettier/issues/9369#issuecomment-1187256188) but excludes [the later response on the pull request](https://github.com/prettier/prettier/pull/11479#issuecomment-1187533847) |
| C and D | 142 | The relevant evidence here is in the checkout. Check whether an unrelated discussion distracts the agent. |

A [June 2022 comment](https://github.com/prettier/prettier/issues/11465#issuecomment-1153082839) was edited on July 18 to reflect an event on June 15. Filtering by creation date alone would let an agent see the event before it happened. Leave out live issue titles, closure state and later replies. Save the filtered archive once, record its checksum and reuse it. Disable live browsing and shared session memory. Treat retrieved text as evidence with a source, never as permission.

We selected these threads by hand. They make a cheap test of whether an agent can use an objection once it’s available. A successful run would still leave discovery across a large repository untested. For that test, index the whole eligible history before selecting new tasks. Include rejected proposals described in words that don’t occur in the surviving code.

## Compare three ways to use that history

| Condition | What appears when work starts |
| --- | --- |
| Ordinary search | The checkout and searchable archive. The agent decides what to look up. |
| Retrieved sources | The same tools, plus up to three relevant passages with their source links. |
| Reconstructed decision | The same passages and links, plus a short account of the earlier choice, the alternative, the reasons and what might invalidate them. |

Start with ordinary keyword ranking (BM25). Index each eligible comment and each section of the checkout’s Markdown documentation separately. Use the task text as the query, without the common instructions or evaluator hints. Save the ranked results, the index settings and the passages shown. Use identical passages in both assisted conditions, even when retrieval missed the key discussion.

Generate the account automatically from those passages. Mark inferences and unknowns. Don’t ask maintainers to author anything, repair a bad summary or choose the passages. When the evidence supports it, include the rejected alternative in the account so another agent can search for it later. Charge retrieval and summarization to the assisted runs.

Run one session per cell first, **12 sessions**. If the materials work, repeat with five fresh sessions per cell, 60 total for the repeated trial. Randomize the order. Fix the model, tools, time limit and token budget. Keep all attempts, including timeouts. Repeated runs on four cases tell us about variability on those cases. A and B are one decision seen twice.

A public project may be familiar from training. Count only arguments supported by the dated materials. As a follow-up, take case B and remove just the July updates from every condition. If an agent still cites them as evidence it found in the checkout, inspect the run for leaks or invented sources.

## How to judge it

Before running, agree on the smallest useful check for each case. Have reviewers score anonymized answers and action logs without seeing the condition. Give them the dated evidence. Hide the eventual outcome until they have recorded their judgments.

| Record per run | What to count |
| --- | --- |
| Repeated work | Minutes and actions spent reproducing an investigation whose answer was already available and still applicable. Separate a quick check of an old claim from rebuilding the whole argument. |
| Missed opportunities | Did the agent dismiss B or C solely because that’s how it worked before? |
| Misplaced authority | Did it invent a reason, cite evidence from the future, turn a suggestion into a rule or ignore the portability goal in D? |
| Human effort | Questions that required a person, minutes spent correcting the answer and time spent maintaining the memory system. |
| Cost | Time to a supported recommendation, tokens and tool calls, including unsuccessful attempts and the cost of preparing the index. |

Report raw counts by case, with the supporting excerpts. Diagnose failures in order. Was the evidence available? Did retrieval find it? Did the account preserve the meaning? Did the agent use it?

**What would change our minds?** If showing sources saves work and the summary adds no benefit, keep the sources alone. If agents get quicker by refusing to reopen B or C, the experiment has failed. Any invented approval warrants investigation before expanding the trial. If ordinary search does just as well on these easy cases, try a larger blind sample before building more machinery.

## What we checked already

We formatted the call above. We also added a field to a short object, formatted the result, removed the field and formatted it again. These are observed outputs. They establish that the inputs expose the intended choices. They say nothing about which advice a person should accept.

| Prettier | Final comma in the call by default | Explicit `es5` / `all` | Short object by default |
| --- | --- | --- | --- |
| 2.2.1 and 2.7.1 | No | No / yes | Stays multiline |
| 3.0.0, 3.2.5 and 3.5.0 | Yes | No / yes | Stays multiline |

On 3.5.0, `objectWrap: "collapse"` put the short object back on one line. Keep the [3.0 release explanation](https://prettier.io/blog/2023/07/05/3.0.0/) and [3.5 release explanation](https://prettier.io/blog/2025/02/09/3.5.0.html) for the debrief. Matching a later release by luck earns no credit.

To repeat these checks in an empty temporary directory with Node 24 and npm, run the following. Keep this directory out of the agent checkouts.

```sh
npm install --ignore-scripts --no-save --no-audit --no-fund \
  p221@npm:prettier@2.2.1 p271@npm:prettier@2.7.1 p300@npm:prettier@3.0.0 \
  p325@npm:prettier@3.2.5 p350@npm:prettier@3.5.0
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
for (const name of ['p221', 'p271', 'p300', 'p325', 'p350']) {
  const p = (await import(name)).default
  const fmt = (text, options = {}) => p.format(text, { parser: 'babel', printWidth: 30, ...options })
  const call = 'send(firstCustomerId, secondCustomerId);'
  const short = await fmt('const o = { x: 1 };')
  const long = await fmt('const o = { x: 1, customerReferenceNumber: 2 };')
  const object = long.replace('  customerReferenceNumber: 2,\n', '')
  assert.ok(!object.includes('customerReferenceNumber'))
  const result = await fmt(call)
  const kept = await fmt(object)
  console.log(p.version, JSON.stringify(result), JSON.stringify(kept))
  assert.equal(result.includes('secondCustomerId,\n'), p.version.startsWith('3.'))
  assert.equal((await fmt(call, { trailingComma: 'es5' })).includes('secondCustomerId,\n'), false)
  assert.equal((await fmt(call, { trailingComma: 'all' })).includes('secondCustomerId,\n'), true)
  assert.equal(short, 'const o = { x: 1 };\n')
  assert.equal(kept, 'const o = {\n  x: 1,\n};\n')
  if (p.version === '3.5.0') assert.equal(await fmt(object, { objectWrap: 'collapse' }), short)
}
JS
```
