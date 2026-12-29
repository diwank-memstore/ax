---
name: ax
description: Apply the principles of agent experience (AX) to a codebase, a proposed change or a handoff. Use when asked to improve a project for coding agents, investigate repeated mistakes, make work easier to check or undo, or decide when to ask the owner.
---

# Principles of Agent Experience

Start with the task at hand. Could an agent do it with just the project and the request, without the earlier conversations?

Look for the rule that says what should happen. How soon could you tell if you got it wrong? What would it take to undo your change without losing anyone else’s work? Count the reviewer’s time too. If a change takes five minutes to make and an hour to check, find out what takes the hour.

## Where to look

Read the section that fits the problem. Each has examples you can adapt.

If you're reviewing files shared in a chat, start with the owner's request and the files you have. If a conclusion depends on a missing test or caller, name the file or example you need.

| What gets in the way? | Guidance |
| --- | --- |
| An agent misses a command or misunderstands it. | [Discovery](references/discovery.md) |
| A rule, preference or limit on what the agent can change is unclear. | [Specification](references/specification.md) |
| A change touches several copies of a rule, interferes with other work or is hard to undo. | [Change](references/change.md) |
| The tests pass on a wrong result or the reviewer can’t tell what changed. | [Verification](references/verification.md) |
| The next session repeats a mistake or can’t safely resume the work. | [Continuity](references/continuity.md) |
| You’re unsure when to ask or what can go ahead. | [Ask or Proceed](references/ask-or-proceed.md) |

## Applying a principle

For a review, point to the file, command or missing decision that caused trouble. Show a case where two plausible interpretations give different results.

Suppose the button says “Undo my last import.” Alice opens the confirmation dialog. Bob imports a file before Alice confirms. Which import will the application undo? A test with one person would pass whether the code picked Alice’s import or the latest one in the workspace.

Check what the owner has already decided. If the case is still open, ask about it and keep working on the parts the answer won’t affect. Stay within the original request. For a review alone, suggest a fix and how to check it. If you find no problem, say what you checked.

When you make a change, leave the next agent a way to repeat the check. In this example, a test with two people would save the next agent from having to rediscover the problem. For a bug fix, run the new test against the old code too. Say what you verified and what you couldn’t check.
