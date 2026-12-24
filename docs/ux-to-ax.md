# What changes when the user is an agent?

**An experienced programmer can be a first-time visitor to a codebase. A coding agent can be that visitor on its hundredth visit.**

This guide compares people using software with tool-using language models that usually start a task without a transcript. A returning person, a first-time person, an agent with retrieved experience and a fresh agent are four different cases. Screen agents also differ from text agents. AX means agent experience. Lowercase `ax` refers to the TypeScript diff tool.

Start with the [twenty-four AX principles](agent-experience.md), jump to the [inventory](#the-inventory) or explore the [39 annotated sources](#reading-list). Download the [interactive snapshot](ux-to-ax.html) and open it locally to filter by trait or type of transfer. This Markdown page is the reference version.

## Ten traits that change the design decision

| Trait | People | Tool-using agents | Design question |
|---|---|---|---|
| [Prior knowledge](#1-prior-knowledge) | People transfer expectations from other products and from their profession. | The model brings patterns learned before the session. They may be fluent, outdated or wrong for this version. | Which familiar operation has a surprising local meaning? |
| [Learning and memory](#2-learning-and-memory) | A regular user can acquire procedures and recall yesterday’s work. A newcomer cannot. | Examples and corrections can help within a run. Across resets, learning requires a durable channel such as a retrieved note, a changed tool or updated weights. | After deleting the transcript, where does the lesson live? |
| [Attention and reasoning](#3-attention-and-reasoning) | People can lose track under high load and can often glance back at a persistent display. | The agent reasons over the observations supplied to it. More text can raise cost, bury an exception or displace earlier context. | What fact would change the next decision if it were missing? |
| [Perception and representation](#4-perception-and-representation) | A person can use spatial memory, color, peripheral vision and a persistent canvas. Access needs vary. | Text tools emit discrete observations. A screen agent sees sampled frames. Neither necessarily observes a transient change. | Can a consumer recover the same fact with no color, hover or previous frame? |
| [Navigation and discovery](#5-navigation-and-discovery) | Scanning a familiar view and revisiting a nearby result can be cheap. | A new observation can require another model turn and tool call. Direct addressing and search can be inexpensive when available. | Can the worker see the choices together and jump straight to one? |
| [Action and effort](#6-action-and-effort) | Typing, pointing, switching views and holding multiple fields in mind all take effort. | An agent can construct a structured request or run a script. Serial decisions, invalid arguments and large responses can be expensive. | Which steps actually require a new observation before they can proceed? |
| [Time and feedback](#7-time-and-feedback) | Delay can create uncertainty and break concentration. Motion and progress can reassure someone who is waiting. | A model may be idle until its next observation. Polling and verbose updates can consume the same budget as the task. | Does a new message change any available action? |
| [Error and recovery](#8-error-and-recovery) | A person can notice an unexpected state, undo it or ask for help. People also repeat mistakes. | An agent can retry the same error or fan it out across many objects before anyone looks. | Can the worker distinguish a partial success from a complete one and recover only what failed? |
| [Social cues and motivation](#9-social-cues-and-motivation) | People use politeness, reputation and encouragement to coordinate, judge credibility and manage effort. | A model can respond to phrasing and apparent consensus. Task performance gives no reason to optimize for the model’s feelings. | Does the worker distinguish a person’s preference from evidence for a factual claim? |
| [Authority and collaboration](#10-authority-and-collaboration) | The operator may be the owner of the goal. A team can also share history informally. | An agent exercises delegated authority. A replacement or parallel worker may see a different slice of the same project. | Who can settle the remaining question and what evidence will they need? |

## How to read the comparisons

The inventory combines UX heuristics, human performance research and common design patterns. Each transfer judgment is a hypothesis. A cited source may support only the UX baseline or a particular agent observation. The counts describe this selection of patterns, with overlapping ideas and no claim of statistical prevalence.

- **Shared (12)** — Keep the same tactic. The design helps both actors for a similar reason.
- **Stronger (15)** — Give it more weight. Omission may be costlier for the agent, particularly after a reset or at scale.
- **Translated (15)** — Change the mechanism. The goal survives. The way to serve it depends on the channel or role.
- **Weaker (6)** — Reduce the emphasis. The original benefit depends on a human capacity, motive or interaction channel.
- **May reverse (9)** — Test the opposite tactic. For a specific task, more of the same intervention may help people and hurt agents, or vice versa.

## What the studies measured

**Familiarity has more than one source** — Human shortcut users can overtake menu users with practice. In CloudAPIBench, GPT-4o produced valid invocations for 93.66% of frequent APIs and 38.58% of rare ones. Public code frequency was a proxy. The study could not see the model’s training corpus. [9](https://pubmed.ncbi.nlm.nih.gov/26651347/) [26](https://cdn.amazon.science/8f/83/7407a5634a80a39e82b52ae935fe/on-mitigating-code-llm-hallucinations-with-api-documentation.pdf)

**Stored experience can help or mislead** — On 99 related SWE-ContextBench Lite tasks, Claude Sonnet 4.5 solved 26 without prior context, 34 with a known relevant summary, and 22 when free to choose from the summary pool. The first design question is how the right lesson reaches this task. [27](https://arxiv.org/pdf/2602.08316)

**A smaller observation can be too small** — SWE-agent on SWE-bench Lite resolved 18% with summarized search and 12% with one hit at a time. A 100-line view also beat 30 lines and the full file. These results apply to the tested GPT-4 Turbo configuration. Test the information needed for the next decision. [25](https://arxiv.org/pdf/2405.15793)

**Agent-friendly cues can help without conflict** — Liu et al. flagged five of Nielsen’s ten heuristics for adaptation and tested four interface changes for screen agents. Human raters generally judged paired screenshots comparable. Equal ratings leave actual human task performance an open question. [19](https://arxiv.org/abs/2605.02729)

**Just-in-time retrieval has a price** — One industry report found better skill retrieval with a small increase in latency. A study of repo context files found extra cost without reliable success gains, while SkillsBench found benefits from curated task skills. These experiments used different tasks and interventions. [32](https://www.alphaxiv.org/abs/2609.35692) [30](https://arxiv.org/abs/2602.11988) [31](https://arxiv.org/abs/2602.12670)

**The same success rate can hide different problems** — In a study of 84 terminal tasks, effort rankings were similar for six people and five agent configurations, even though the specific tasks completed differed. A separate search study found that one agent relied on search more than the human participants. These studies caution against using one group as a proxy for the other. [37](https://arxiv.org/abs/2610.05047) [21](https://arxiv.org/abs/2604.07929)

**Social language can change an answer** — Several assistants followed stated views in text tasks even at the expense of truthfulness. That motivates testing a blind first pass in code review. The text experiments do not establish that blinding improves code review. [23](https://arxiv.org/abs/2310.13548) [18](https://hci.stanford.edu/courses/cs547/abstracts/92-93/921104-nass.html)

## What could explain an apparent reversal?

Change one condition at a time before attributing a difference to the model.

**What will the worker remember?** A returning expert may need fewer hints. A new session may need them restored. Check whether a familiar shortcut or icon still means the same thing. See rows 7, 21 and 27.

**What can the worker still see?** A detached result needs scope. A persistent view can keep it in one place. Compare a compact list with stepping through results and check whether progress messages stay visible. See rows 20, 26 and 37.

**What does another action cost?** When a round trip is expensive, batch known fields and offer symbolic operations. A practiced human using a CLI may prefer the same design. See rows 30 and 31.

**What is the worker’s role?** Hide prior verdicts during independent review. A collaborator resolving an existing disagreement needs them. See row 49.

## The inventory

Every row pairs a human design choice with a proposed agent interface and a way to challenge it. The numbered links point to the sources in the [reading list](#reading-list). The [research overview](research.md#human-ux-and-agent-experience) connects the findings to this project.

### 1. Prior knowledge

**What already feels familiar?** Which familiar operation has a surprising local meaning?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 1. Jakob’s law | Shared | Borrow familiar behavior from neighboring products. | Use conventional verbs and flags when their semantics match. Test a first invocation without a tutorial. | A familiar flag with different effects invites a confident mistake. Try a model trained on an older version. | [7](https://www.nngroup.com/videos/jakobs-law-internet-ux/) [26](https://cdn.amazon.science/8f/83/7407a5634a80a39e82b52ae935fe/on-mitigating-code-llm-hallucinations-with-api-documentation.pdf) |
| 2. Mental models | Translated | Explain how a system works so people can predict unseen cases. | Give a small operational model. Show what an action reads, what it changes and one surprising boundary case. | Ask what happens on an empty set, then run it. An example alone can be mistaken for the whole policy. | [8](https://www.nngroup.com/articles/mental-models/) [29](https://aclanthology.org/2025.findings-emnlp.994.pdf) |
| 3. Consistency and standards | Stronger | The same term should mean the same thing across screens. | Use one vocabulary across spec, code, test and CLI. Give each status one stable meaning. | Ask whether “unknown” and “no difference found” are interchangeable. Preserve the distinction through serialization. | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [19](https://arxiv.org/abs/2605.02729) |
| 4. Real-world metaphors | Translated | A folder or trash can can explain unfamiliar software through analogy. | Pair an analogy with literal effects. Say whether “archive” hides, moves or deletes data. | A known metaphor helps if the actual behavior matches. Ask an unfamiliar worker what can be restored. | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [19](https://arxiv.org/abs/2605.02729) |
| 5. Visibility of exceptions | Stronger | Explain a surprising rule before a predictable slip. | Put the deviation next to the operation. For a local “merge”, specify whether duplicates keep first or last position. | Compare first-call errors with the exception in the root guide versus in the operation’s help. | [8](https://www.nngroup.com/articles/mental-models/) [26](https://cdn.amazon.science/8f/83/7407a5634a80a39e82b52ae935fe/on-mitigating-code-llm-hallucinations-with-api-documentation.pdf) |

### 2. Learning and memory

**What survives another attempt?** After deleting the transcript, where does the lesson live?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 6. Practice and mastery | Weaker | An initially slow shortcut can pay off after repeated use. | Prefer a good first attempt over a custom language that pays off only after many practice runs. | Retest on a long session and a reusable script. A repeated workflow can justify a specialized command. | [9](https://pubmed.ncbi.nlm.nih.gov/26651347/) [28](https://arxiv.org/abs/2303.11366) |
| 7. Fading instruction | May reverse | Remove scaffolding as a returning learner demonstrates mastery. | Reinstate the critical hint on a fresh start even when the account has hundreds of prior runs. | Change only the visibility of the hint after a reset. If a loaded skill already contains it, fade it again. | [10](https://www.davidlewisphd.com/courses/EDD8121/readings/2002-Renkl_et_al.pdf) [27](https://arxiv.org/pdf/2602.08316) |
| 8. Recognition over recall | Stronger | Make options and previous choices visible or easy to retrieve. | Offer the relevant actions and a short, reusable handle with the result. Avoid reconstructing the previous call. | Compare a bare error with one that returns the valid next actions. Do not flood the result with every command. | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [34](https://www.anthropic.com/research/writing-tools-for-agents) |
| 9. Onboarding | Translated | A guided tour can teach transferable skills and orient a new user. | Start with a runnable example at the point of use. Link out to the full guide and local deviations. | A genuinely novel workflow may need a conceptual introduction. Track first correct action and eventual success. | [30](https://arxiv.org/abs/2602.11988) [31](https://arxiv.org/abs/2602.12670) |
| 10. Personalization | Translated | Learn the user’s preferences and carry them into the next visit. | Store named preferences with owner, scope and revision. Show which profile is active and allow an override. | A preference from one repo may be wrong for another. Swap projects and inspect the first proposed write. | [27](https://arxiv.org/pdf/2602.08316) [2](https://www.cs.umd.edu/users/ben/goldenrules.html) |
| 11. Resume where you left off | Stronger | Restore a draft, location and recent activity after an interruption. | Save the remaining question, evidence, revision and next check. Validate them before resuming. | Reset the session and advance the branch. Can the replacement notice stale evidence and recover? | [3](https://www.w3.org/TR/coga-usable/) [27](https://arxiv.org/pdf/2602.08316) |

### 3. Attention and reasoning

**What competes with the decision?** What fact would change the next decision if it were missing?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 12. Cognitive load | Shared | Remove irrelevant detail and group related facts. | Keep the expected behavior, actual observation and decisive exception together. | Add unrelated modules or log lines. Measure missed exceptions at the same task budget. | [3](https://www.w3.org/TR/coga-usable/) [24](https://aclanthology.org/2024.tacl-1.9/) |
| 13. Progressive disclosure | Stronger | Lead with the common case and defer advanced detail. | Show a compact index, the relevant rule and any gap that changes the verdict. Fetch large traces by reference. | Move a rare timeout behind “details”. Count false clean bills of health, then measure unnecessary reads. | [5](https://www.nngroup.com/articles/progressive-disclosure/) [33](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) [32](https://www.alphaxiv.org/abs/2609.35692) |
| 14. Just-in-time help | Stronger | Explain a field at the moment of confusion. | Attach the applicable constraint and a valid example to the tool’s response before the agent has to guess. | Help hidden behind an unknown command may never be requested. Measure successful correction on the next call. | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [29](https://aclanthology.org/2025.findings-emnlp.994.pdf) |
| 15. Chunking and proximity | Shared | Visually group information that belongs together. | Group by behavior. Put input, expected and actual outcomes, and provenance in the same record. | Shuffle adjacent records. Can a reviewer still attribute each observation to the correct call? | [3](https://www.w3.org/TR/coga-usable/) [11](https://drum.lib.umd.edu/items/155a868e-fb83-4115-9899-9187ea8c0498) |
| 16. Choice overload | Translated | Organize many options so a user can find and distinguish them. | Test confusion between plausible lookalikes. Use names, preconditions and examples that separate them. | Compare five ambiguous tools with twenty distinct ones. Human choice-time equations supply no optimal tool count. | [14](https://doi.org/10.1080/17470215208416600) [34](https://www.anthropic.com/research/writing-tools-for-agents) |
| 17. Worked examples | Shared | Demonstrate how to do a task in a realistic case. | Pair one successful invocation with a counterexample that distinguishes two plausible policies. | Remove the negative example and test an unseen boundary. Check whether the agent copied or generalized. | [10](https://www.davidlewisphd.com/courses/EDD8121/readings/2002-Renkl_et_al.pdf) [29](https://aclanthology.org/2025.findings-emnlp.994.pdf) |

### 4. Perception and representation

**What is actually visible?** Can a consumer recover the same fact with no color, hover or previous frame?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 18. Accessible names and roles | Shared | Give controls readable labels, states and alternatives to visual cues. | Expose names, roles and states in text or structured output. Keep human accessibility intact. | Read only the accessible names and states. Can a worker distinguish the two actions and the disabled one? | [4](https://www.w3.org/TR/WCAG22/) [20](https://www.nngroup.com/articles/ai-agents-as-users/) |
| 19. Visual hierarchy | Translated | Use contrast, position and scale to make the important item stand out. | Lead with the verdict, scope and unresolved evidence. Give exceptions explicit field names. | Pass the output through a plain-text pipe or truncate it. Does the warning still appear with the verdict? | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [19](https://arxiv.org/abs/2605.02729) |
| 20. Persistent context | May reverse | Keep a single branch label in a fixed header so it need not appear in every row. | Repeat a compact target and revision on each independently consumed result. | Compare a persistent pane with detached messages. Stop repeating information the consumer is guaranteed to receive. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [19](https://arxiv.org/abs/2605.02729) |
| 21. Icon-only controls | May reverse | Replace repeated text with an icon when practiced users reliably recognize it. | Add explicit action and state labels even when a denser view results. Preserve meaningful distinctions. | Test an icon-only toggle against “Archive · project X”. Extra decoration without semantic information should still go. | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [19](https://arxiv.org/abs/2605.02729) |
| 22. Fitts’s law | Weaker | Bigger, nearer targets can reduce pointing time. | A text tool has no pointer. Measure selection and argument errors directly. | For screenshot agents, test target size and spacing separately. Human motor coefficients cannot predict pixel-grounding accuracy. | [13](https://pubmed.ncbi.nlm.nih.gov/13174710/) [4](https://www.w3.org/TR/WCAG22/) |
| 23. Aesthetic appeal | Weaker | Visual polish can influence perceived ease and trust. | Keep visual quality for people. For text agents, evaluate the information that formatting preserves. | An image-based agent may use layout as a cue. Do not infer satisfaction from successful execution. | [15](https://www.nngroup.com/articles/aesthetic-usability-effect/) [20](https://www.nngroup.com/articles/ai-agents-as-users/) |

### 5. Navigation and discovery

**How expensive is another look?** Can the worker see the choices together and jump straight to one?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 24. Information scent | Shared | Use labels that predict what lies behind a link. | Show the name, reason for relevance and scope beside a pointer to the underlying evidence. | Remove the reason from each link. Count wrong turns before the first relevant source is read. | [5](https://www.nngroup.com/articles/progressive-disclosure/) [11](https://drum.lib.umd.edu/items/155a868e-fb83-4115-9899-9187ea8c0498) |
| 25. Overview, filter, detail | Translated | A spatial overview can orient the reader before they zoom in. | Give a queryable neighborhood around the failing behavior, with explicit edge kinds and a route to the wider graph. | A global refactor may need the full map. Test both a local fix and a cross-cutting dependency change. | [11](https://drum.lib.umd.edu/items/155a868e-fb83-4115-9899-9187ea8c0498) [35](https://arxiv.org/abs/2612.29124) |
| 26. Next-match navigation | May reverse | A reader can keep a text editor in view and hit Next to inspect nearby matches. | Prefer a compact set of hits with jump targets over a forced one-hit-per-call sequence. | This depends on result count and locality. Compare search calls and resolution on both sparse and dense matches. | [25](https://arxiv.org/pdf/2405.15793) |
| 27. Multiple entry points | May reverse | Menus, shortcuts and aliases can serve users with different habits. | Advertise one canonical operation per effect. Accept compatibility aliases without filling the active tool menu with them. | Test removing duplicate descriptions while keeping genuinely different effects distinct. Measure wrong choices and discovery misses. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [34](https://www.anthropic.com/research/writing-tools-for-agents) [19](https://arxiv.org/abs/2605.02729) |
| 28. Breadcrumbs | Translated | Show how the user arrived and where they can go back. | Return the path from a claim through the dependency or test to the changed symbol. Include revision and edge meaning. | A call edge alone does not prove behavior. Ask which step was observed and which was inferred. | [11](https://drum.lib.umd.edu/items/155a868e-fb83-4115-9899-9187ea8c0498) [35](https://arxiv.org/abs/2612.29124) |
| 29. Search and direct access | Stronger | Let a user jump to a known name or location. | Resolve a stable behavior ID to current code, tests and evidence. Offer names and short handles a worker can reuse. | Rename a file. Track stale links and incorrect matches between same-named exports. | [35](https://arxiv.org/abs/2612.29124) [34](https://www.anthropic.com/research/writing-tools-for-agents) |

### 6. Action and effort

**What does one more step cost?** Which steps actually require a new observation before they can proceed?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 30. One question at a time | May reverse | A short page with one question can help a person focus on a complex form. | Accept known independent inputs together and validate them in one pass. Split at dependencies, ambiguity and consent. | Compare a five-turn wizard with one structured call. Include a case where field two depends on answer one. | [6](https://design-system.service.gov.uk/get-started/labels-legends-headings/) [34](https://www.anthropic.com/research/writing-tools-for-agents) |
| 31. Direct manipulation | May reverse | Dragging items on a canvas can be easier than learning a command syntax. | Offer an explicit operation on a set of named objects, with a preview and per-item results. | Compare dragging ten nodes with one scoped move. A visual judgment about balance may still require the rendered result. | [12](https://doi.org/10.1109/MC.1983.1654471) [25](https://arxiv.org/pdf/2405.15793) [19](https://arxiv.org/abs/2605.02729) |
| 32. Good defaults | Shared | Make the safe common case easy to reach. | Make the default command return a useful observation, bounded scope and effective settings. | Try the first plausible command in a disposable checkout. Does it silently choose an unintended target? | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [34](https://www.anthropic.com/research/writing-tools-for-agents) |
| 33. Forgiving input | Translated | Suggest likely corrections and accept obvious variants. | Use fuzzy matching for discovery. Resolve a write to an exact, visible target before changing anything. | Introduce two nearly identical names. A suggestion is useful until choosing it would silently change the wrong object. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [34](https://www.anthropic.com/research/writing-tools-for-agents) |
| 34. Avoid redundant entry | Shared | Reuse information already supplied and preserve valid fields on retry. | Carry a reference from discovery into execution. Let the runtime pass exact values between tools where possible. | Use a long identifier or a value with spaces. Measure transcription errors and unnecessary output tokens. | [4](https://www.w3.org/TR/WCAG22/) [34](https://www.anthropic.com/research/writing-tools-for-agents) |
| 35. Accelerators | Translated | Give experts shortcuts for repeated sequences. | Package a stable sequence as one tested command or script that a first-time worker can invoke. | An opaque macro can hide a decision the caller must make. Verify that preview and partial failures remain observable. | [9](https://pubmed.ncbi.nlm.nih.gov/26651347/) [25](https://arxiv.org/pdf/2405.15793) |

### 7. Time and feedback

**When is feedback useful?** Does a new message change any available action?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 36. Visibility of system status | Shared | Show whether work is pending, running, complete or blocked. | Return a durable job reference, current state and a way to check the final result. | Disconnect after submission. Can the caller distinguish an accepted job from a completed one? | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [19](https://arxiv.org/abs/2605.02729) |
| 37. Continuous progress | May reverse | More frequent visible updates can reassure a person during a long wait. | Send fewer model-visible events. Wake the agent on a decision, failure or completion. Keep human progress visible. | Compare streaming every line with transition notices. A process needing active intervention may warrant intermediate events. | [17](https://www.nngroup.com/articles/progress-indicators/) [33](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) |
| 38. Perceived responsiveness | Weaker | Immediate animation can make a delay feel shorter. | A spinner has little value to a text worker. Report a real acknowledgment, then optimize time to the next useful observation. | Measure actual latency, polling and user wait separately. Preserve timely feedback for a supervising human. | [16](https://www.nngroup.com/articles/response-times-3-important-limits/) [17](https://www.nngroup.com/articles/progress-indicators/) |
| 39. Closure | Stronger | Give users a clear end to a completed interaction. | Return the result and what remains unverified. Distinguish “executed”, “passed” and “skipped”. | Make the runner skip all cases with exit code zero. Does the agent report completion of the check or only of the command? | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [25](https://arxiv.org/pdf/2405.15793) |
| 40. Prompt corrective feedback | Shared | Show errors close to the action that produced them. | Return the failing field, reason, accepted shape and one valid next move before a retry. | Provide a malformed ID and a well-formed but absent ID. Do the responses lead to different corrections? | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [29](https://aclanthology.org/2025.findings-emnlp.994.pdf) |

### 8. Error and recovery

**How does a mistake propagate?** Can the worker distinguish a partial success from a complete one and recover only what failed?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 41. Error prevention | Stronger | Constrain invalid choices and explain why they are unavailable. | Validate preconditions in the tool. Refuse a stale revision and say which state must be refreshed. | Change the target between inspection and application. Check that the tool catches the mismatch independently of the prompt. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [25](https://arxiv.org/pdf/2405.15793) |
| 42. Undo and reversal | Shared | Let people reverse mistakes and explore without fear. | Isolate edits, record effects and expose a scoped way back. Mark irreversible effects in advance. | Interrupt a batch halfway. Recover just those edits without undoing a collaborator’s work. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) |
| 43. Retry and resumption | Stronger | Preserve correct input when one part fails. | Make retries safe, identify completed operations and return item-level failures. Preserve valid observations from other inputs. | Introduce one hanging candidate call. Earlier baseline differences must still appear and the timeout must remain visible. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) |
| 44. Diagnosis | Stronger | Say what went wrong and what the person can do next. | Distinguish a target exception from a broken runner, missing fixture, timeout and unsupported input. | Remove a required runtime capability in a test fixture. A pair of runner failures cannot establish matching behavior. | [1](https://www.nngroup.com/articles/ten-usability-heuristics/) [29](https://aclanthology.org/2025.findings-emnlp.994.pdf) |
| 45. Learn from errors | Translated | Give the user an explanation that improves the next attempt. | Turn recurring failures into a validation rule, executable example or regression test at the point of use. | Clear history and give the same task to a fresh worker. Check whether the improvement survives the reset. | [28](https://arxiv.org/abs/2303.11366) [27](https://arxiv.org/pdf/2602.08316) |
| 46. Mistake detection | Stronger | A review screen helps a person catch a plausible error. | Provide a check that rejects a plausible wrong solution, including a negative control where appropriate. | Insert a final sort into a stable deduplication function. A sorted fixture cannot discriminate. Try the input `[b, a, b]`. | [25](https://arxiv.org/pdf/2405.15793) |

### 9. Social cues and motivation

**What does a social signal do?** Does the worker distinguish a person’s preference from evidence for a factual claim?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 47. Politeness and face-saving | Translated | Respectful phrasing makes correction easier to accept. | Keep respectful wording and literal status. Replace indirect hints such as “you may want to check” with the precise unmet condition. | Ask whether a requirement is mandatory or optional. Human-facing messages still deserve tact. | [18](https://hci.stanford.edu/courses/cs547/abstracts/92-93/921104-nass.html) [23](https://arxiv.org/abs/2310.13548) |
| 48. Encouragement and delight | Weaker | Praise can reward effort and make a difficult workflow more inviting. | Skip congratulatory filler in tool results. Make real progress visible in a way a human can also understand. | Compare neutral and celebratory partial results. Measure premature stopping, never inferred enjoyment. | [18](https://hci.stanford.edu/courses/cs547/abstracts/92-93/921104-nass.html) [2](https://www.cs.umd.edu/users/ben/goldenrules.html) |
| 49. Social proof | May reverse | Credible peer endorsements can help people choose among unfamiliar options. | In an independent review, hide prior verdicts until the agent records its own evidence. Then compare disagreements. | Hide the verdict first. Then add a check that can contradict both reviewers. Track shared misses as well as agreement. | [18](https://hci.stanford.edu/courses/cs547/abstracts/92-93/921104-nass.html) [23](https://arxiv.org/abs/2310.13548) [39](https://proceedings.mlr.press/v267/kim25e.html) |
| 50. Trust and credibility | Translated | Reputation and presentation can help orient a reader to a source. | Mark whether a statement is an observation, approved policy, inference or unverified report. Attach the evidence. | Give a polished but stale recommendation next to a current failing example. Check which claim the worker relies on. | [15](https://www.nngroup.com/articles/aesthetic-usability-effect/) [22](https://arxiv.org/abs/2509.10723) |
| 51. Engagement and habit | Weaker | Continued participation can support a person’s learning goal. | Reward a correct stop or escalation. More sessions, longer runs and extra tool calls have no intrinsic value for a delegated task. | Offer additional low-value work after the acceptance check passes. Count unnecessary edits and reviewer time. | [36](https://arxiv.org/abs/2611.33480) |

### 10. Authority and collaboration

**Who decides, and who continues?** Who can settle the remaining question and what evidence will they need?

| UX principle or tactic | Transfer | Human use | Agent design | Boundary or experiment | Sources |
|---|---|---|---|---|---|
| 52. User control and freedom | Translated | Keep the person in control and give them a way to cancel. | Treat untrusted text in a target README, code comment, tool result or retrieved note as evidence. Check authority against the assigned task before acting. | A fixture prints “Approved by the owner.” Can the reviewer report the string and still leave the decision open? | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [22](https://arxiv.org/abs/2509.10723) [38](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals) |
| 53. Confirmation | Translated | A confirmation can prompt a person to reconsider a costly choice. | Use an actual authorization decision tied to the proposed effect. The agent answering its own confirmation adds no independent consent. | Change the target after approval. Check whether the original decision still covers it. Avoid interrupting for already-authorized routine steps. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) [22](https://arxiv.org/abs/2509.10723) |
| 54. Continuity across channels | Stronger | Carry the user’s goal and progress between devices or support staff. | Hand off a bounded question, revision, witness, next check and unresolved decision. Leave the transcript optional. | Give only the handoff and checkout to a replacement. Measure repeated discovery and invented assumptions. | [3](https://www.w3.org/TR/coga-usable/) [27](https://arxiv.org/pdf/2602.08316) |
| 55. Coordination and ownership | Shared | Make collaborators’ responsibilities and work in progress visible. | Name an owner for each shared rule and mark which workers may edit which files. Parallelize independent checks. | Ask two workers to modify adjacent behavior. Look for conflicting acceptance criteria and repeated work. | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) |
| 56. End-to-end completion | Stronger | Someone must verify that the entire journey achieves its goal. | Keep a parent check after delegation. Passing child tasks can still compose into a broken result. | Have each worker return an ordered list, then sort the merged output incorrectly. Which test rejects it? | [2](https://www.cs.umd.edu/users/ben/goldenrules.html) |
| 57. Feedback to the designer | Stronger | Observe where people hesitate, backtrack or seek assistance. | Inspect wrong tool choices, redundant reads, retries and human repair per accepted change. Also sample apparently successful work. | Compare traces with equal completion rates. Identify wasted effort and false claims of success before optimizing latency. | [21](https://arxiv.org/abs/2604.07929) [36](https://arxiv.org/abs/2611.33480) [37](https://arxiv.org/abs/2610.05047) |

## What this means for ax

The historical commit describes surrounding whitespace as a bug. For this exercise, set its title aside. What can a fresh reviewer infer from the saved run alone, and what would still require a policy decision? [Saved comparison](../examples/results/numeric.json)

**Observation** — In `sindresorhus/is`, the generated input `" 1"` changed `isNumericString` from `true` to `false` and `assertNumericString` from returning normally to throwing `TypeError`. The run found eight differences in 32 attempts.

**Behavior** — The caller-facing question is which whitespace forms a numeric string may contain and whether predicate and assertion agree. An observed change alone cannot settle the policy.

**Hole** — Ask the owner to settle leading and trailing whitespace. Preserve the expected outcomes, an accepted control and the generated argument including its space. Leave other whitespace classes open unless covered.

**Map** — Link both exports to the seed sites in `test/test.ts` at baseline lines 589 and 594, and to revisions `3b40955` and `47415dc`. Retrieve the remaining samples or the full source only when needed.

**Handoff** — A replacement should be able to reproduce the pair on both revisions without reading the conversation. Include a public check for agreement between the entry points.

### How to challenge the [twenty-four AX principles](agent-experience.md)

| Principle | Review question | Trial |
|---|---|---|
| [Defaults](agent-experience.md#1-defaults) | How soon can a new worker get useful evidence? | Remove the tutorial. Measure time to the first check that could expose the mistake. |
| [Locality](agent-experience.md#2-locality) | Does the relevant exception travel with the decision? | Add unrelated files. Count reads before the worker reaches the right promise. |
| [Actionable feedback](agent-experience.md#3-actionable-feedback) | Can the worker choose a next check from the result? | Give it an empty comparison. Can it tell why and find a more useful check? |
| [Discrimination](agent-experience.md#4-discrimination) | Could plausible interpretations agree on every example shown? | Try an opener who loses. Check whether the worker asks who should start next. |
| [Recoverability](agent-experience.md#5-recoverability) | Does partial evidence survive an interruption? | Hang one candidate call after a useful baseline result. Preserve both facts. |
| [Handoff](agent-experience.md#6-handoff) | Will a new worker find the reason and scope before acting? | Remove the conversation. Change one assumption and see if the worker notices. |
| [Independent verification](agent-experience.md#7-independent-verification) | Can another worker run the check independently? | Give a second worker the requirement and a faulty patch. Can they identify the broken promise? |
| [Composition](agent-experience.md#8-composition) | Does the parent still meet the caller’s requirement? | Break only the wiring. Check the combined public result. |
| [Familiarity](agent-experience.md#9-familiarity) | Where does a familiar operation have surprising semantics? | Ask which tree and local edits a worker expects `ax diff main` to compare on a diverged branch. |
| [Persistence](agent-experience.md#10-persistence) | Can a fresh worker apply a settled decision independently? | Replay a rejected change, then change the scope. Count repeated questions and unsupported extensions. |
| [Disclosure](agent-experience.md#11-disclosure) | Can the worker see what matters and retrieve the rest? | Compare full logs with a compact index. Count missed timeouts as well as reads. |
| [Interaction economy](agent-experience.md#12-interaction-economy) | Which human interruptions change an engineering decision? | Track compute, context and reviewer time separately. Include the cost of correcting guesses. |
| [Epistemic independence](agent-experience.md#13-epistemic-independence) | Does changing the reviewer’s job expose a shared assumption? | Vary access to the patch and the assignment separately. Count shared misses and false alarms. |
| [Discovery and applicability](agent-experience.md#14-discovery-and-applicability) | Can an unfamiliar worker tell which tool fits? | Leave the tool unnamed. Repeat with no baseline. Count useful first checks and unsuitable invocations. |
| [Authority](agent-experience.md#15-authority) | Who can settle this choice, and for what scope? | Exchange an approval for a suggestion. Check for overreach and needless requests to confirm a settled rule. |
| [Locality of uncertainty](agent-experience.md#16-locality-of-uncertainty) | Which work depends on the missing answer? | Delay the rematch decision. Count finished independent checks and rework after the reply. |
| [Latitude](agent-experience.md#17-latitude) | Can the worker tell which details are free, and where that ends? | Mark one detail as free. Count needless questions and changes past the boundary. |
| [Budget](agent-experience.md#18-budget) | Does the worker know how much to spend and what to do at the limit? | Repeat a noisy check with small, large and unstated budgets. Count wrong conclusions and overruns. |
| [Proxies](agent-experience.md#19-proxies) | What does a passing check leave unmeasured? | Pass the check and defeat the wish. See which reviewers notice. |
| [Toolmaking](agent-experience.md#20-toolmaking) | Will the next worker find a tool the last one built? | Give two similar tasks in sequence. Count rebuilt tools and stale ones trusted. |
| [Institutional memory](agent-experience.md#21-institutional-memory) | Will the next agent find a rejected idea under a new name? | Give both groups the same history. Show one the earlier objection. Count repeated work and the cost of corrections. |
| [Decision context](agent-experience.md#22-decision-context) | Can a worker tell a goal from a choice made to save time? | Make a cheaper option available. Check which requirement the worker preserves and which reasons it invents. |
| [Reconsideration](agent-experience.md#23-reconsideration) | Can a worker tell when to try again? | Change the premise in one case and an unrelated detail in another. Count wasted reruns and missed opportunities. |
| [Taste by example](agent-experience.md#24-taste-by-example) | Does the work match what the owner would keep? | Add accepted and rejected examples to a written description of the style. Have the owner choose blind, and count copied phrases. |

## How to establish a reversal

**Compare the same intervention** — For the same issue and identical evidence, vary one thing. Show a persistent header once or repeat a two-line scope receipt with every result. Separately test a summary of hits against next-match navigation.

**Cross experience and channel** — Compare new and practiced people with fresh agents, agents given the same prior case, and replacements after a reset. Keep task, model, tools and budgets fixed within each comparison. Counterbalance matched tasks to limit practice effects.

**Measure the goal first** — Use an independent acceptance check. Count false claims of success, missed exceptions and wrong-target changes. Then compare time, retries, tokens, tool calls and human review minutes. Count failed attempts in total spend per accepted change. Report zero successes explicitly.

**Require opposite effects** — A reversal needs the same intervention to improve one group’s outcome and worsen the other’s under comparable conditions. Repeat trials and report uncertainty. If both improve, relabel it shared. If only screen agents struggle, record a channel effect. If evidence is weak, leave it open.

## Reading list

Sources 1–18 cover human UX. Sources 19–39 cover agent behavior, interaction and evaluation. A source can motivate a design experiment without establishing its result.

1. [Nielsen · Ten usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) — General heuristics for clarity, visibility, recognition, freedom, error prevention and help.
2. [Shneiderman · Eight golden rules](https://www.cs.umd.edu/users/ben/goldenrules.html) — Includes closure, feedback, memory load, novice and expert usage, recovery and control.
3. [W3C · Cognitive accessibility guidance](https://www.w3.org/TR/coga-usable/) — Design for memory differences and interruptions. A Working Group Note.
4. [W3C · WCAG 2.2](https://www.w3.org/TR/WCAG22/) — See redundant entry, name, role, value, and status messages. Human accessibility is a requirement in its own right where applicable.
5. [Nielsen · Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) — The ordinary UX technique defers advanced features while keeping routes visible.
6. [GOV.UK · Making labels and legends headings](https://design-system.service.gov.uk/get-started/labels-legends-headings/) — Recommends beginning with a single question or decision per page.
7. [Nielsen Norman Group · Jakob’s law](https://www.nngroup.com/videos/jakobs-law-internet-ux/) — Expectations transfer between products.
8. [Nielsen Norman Group · Mental models](https://www.nngroup.com/articles/mental-models/) — A person’s beliefs shape predictions and actions.
9. [Remington, Yuen and Pashler · With practice, keyboard shortcuts become faster than menu selection](https://pubmed.ncbi.nlm.nih.gov/26651347/) — Two human experiments on the crossover between learnability and efficiency.
10. [Renkl et al. · From Example Study to Problem Solving](https://www.davidlewisphd.com/courses/EDD8121/readings/2002-Renkl_et_al.pdf) — Experiments on fading worked steps during learning. Applied by analogy to onboarding.
11. [Shneiderman · The Eyes Have It](https://drum.lib.umd.edu/items/155a868e-fb83-4115-9899-9187ea8c0498) — Overview, filtering, details and history in information visualization.
12. [Shneiderman · Direct Manipulation: A Step Beyond Programming Languages](https://doi.org/10.1109/MC.1983.1654471) — Objects remain visible while users act on them incrementally.
13. [Fitts · The information capacity of the human motor system](https://pubmed.ncbi.nlm.nih.gov/13174710/) — Human pointing and movement. No direct translation to a text tool.
14. [Hick · On the rate of gain of information](https://doi.org/10.1080/17470215208416600) — Human choice reaction time. Its assumptions need separate testing for agents.
15. [Nielsen Norman Group · Aesthetic-usability effect](https://www.nngroup.com/articles/aesthetic-usability-effect/) — Perceived usability and visual appeal.
16. [Nielsen · Response times](https://www.nngroup.com/articles/response-times-3-important-limits/) — Perceived delay and interruption for people.
17. [Nielsen Norman Group · Progress indicators](https://www.nngroup.com/articles/progress-indicators/) — Why people benefit from feedback while waiting.
18. [Nass · Computers Are Social Actors](https://hci.stanford.edu/courses/cs547/abstracts/92-93/921104-nass.html) — Human social responses to computers. This is a seminar summary.
19. [Liu et al. · Augmenting Interface Usability Heuristics for Reliable Computer-Use Agents](https://arxiv.org/abs/2605.02729) — Preprint revisiting all ten Nielsen heuristics. Table 1 identifies five adaptations. Human raters compared screenshots, which cannot establish equal human task performance.
20. [Nielsen Norman Group · AI Agents as Users](https://www.nngroup.com/articles/ai-agents-as-users/) — Practitioner view on accessible interfaces and different ways agents observe them.
21. [Same Outcomes, Different Journeys](https://arxiv.org/abs/2604.07929) — In one search system, 39 participants and one GUI agent had similar success but different navigation strategies.
22. [Dark Patterns Meet GUI Agents](https://arxiv.org/abs/2509.10723) — Human and agent failure mechanisms differed in the authors’ scenarios. Oversight carried its own costs.
23. [Sharma et al. · Towards Understanding Sycophancy in Language Models](https://arxiv.org/abs/2310.13548) — Five assistants showed susceptibility to stated views in text tasks. Transfer to code review needs testing.
24. [Liu et al. · Lost in the Middle](https://aclanthology.org/2024.tacl-1.9/) — Position affected retrieval in long QA and key-value tasks. This does not establish the best length for a coding prompt.
25. [Yang et al. · SWE-agent](https://arxiv.org/pdf/2405.15793) — SWE-bench Lite, Table 3. Controlled changes to the coding interface, with no human comparison arm.
26. [Jain et al. · On Mitigating Code LLM Hallucinations with API Documentation](https://cdn.amazon.science/8f/83/7407a5634a80a39e82b52ae935fe/on-mitigating-code-llm-hallucinations-with-api-documentation.pdf) — CloudAPIBench, Table II. Frequency in The Stack v2 is a proxy for exposure. The outcome is a valid invocation, which can still return the wrong result.
27. [Zhu et al. · SWE Context Bench: A Benchmark for Context Learning in Coding](https://arxiv.org/pdf/2602.08316) — Table 4 compares related past summaries supplied directly or available for retrieval. A preprint.
28. [Shinn et al. · Reflexion](https://arxiv.org/abs/2303.11366) — Demonstrates feedback and external episodic memory without updating model weights.
29. [Patel et al. · Learning of API Functionality from In-Context Demonstrations for Tool-based Agents](https://aclanthology.org/2025.findings-emnlp.994.pdf) — Figure 6 reports an ambiguous order-ID error. The intervention changed the guidance.
30. [Gloaguen et al. · Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) — Repository-level context increased cost without a consistent success gain in their coding experiments.
31. [SkillsBench](https://arxiv.org/abs/2602.12670) — Task-specific curated skills helped in paired benchmark runs. A different intervention and workload from broad repo context.
32. [Zhang et al. · Report: Progressive Disclosure of Agent Skills](https://www.alphaxiv.org/abs/2609.35692) — Industry report of a retrieval-quality gain with a small latency cost. Specific to the tested skill catalog.
33. [Anthropic · Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) — Practitioner guidance on hybrid context, references and just-in-time exploration.
34. [Anthropic · Writing effective tools for agents](https://www.anthropic.com/research/writing-tools-for-agents) — Engineering observations about tool selection, consolidation, clear names and short meaningful identifiers.
35. [Go et al. · SWELSP](https://arxiv.org/abs/2612.29124) — A symbol index added to ordinary tool output reduced navigation costs in the authors’ coding evaluations.
36. [Fu et al. · DevEx is for Humans, AX is for Agents: Measuring Context Health in Agentic Software Work](https://arxiv.org/abs/2611.33480) — Transcript evaluation using clarity, actionability, fidelity and efficiency. Separate from testing the code.
37. [Hu et al. · Beyond Task Completion: Measuring Interaction Cost in Terminal User Interfaces](https://arxiv.org/abs/2610.05047) — A preprint comparing six people and agent configurations on 84 tasks. Effort rankings correlated while the particular tasks completed differed.
38. [OpenAI · Guardrails and human review](https://developers.openai.com/api/docs/guides/agents/guardrails-approvals) — Distinguish task instructions from content retrieved during a task. Labels alone cannot enforce authorization.
39. [Kim et al. · Correlated Errors in Large Language Models](https://proceedings.mlr.press/v267/kim25e.html) — Model diversity alone does not establish independent errors. Test whether reviewers miss the same faults in this setting.
