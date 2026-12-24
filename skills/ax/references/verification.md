# D. Verification

## D1. Verifiability

Make the effects of a change visible so an agent can check them against what was asked for.

*In practice:* Import a file with three contacts, one of them a duplicate. Show which two were added and which one was skipped, and let the agent look up all three afterwards.

An import can report the right counts and still skip the wrong person. Make it cheap to check the result while the change is small. If a check didn’t run or only covered part of the request, show that with the result so the next agent knows what’s left to check.

## D2. Independent Verification

The author of a change shouldn’t be able to make it pass by weakening the check.

*In practice:* If a patch changes a function and its tests, run the original tests against the new function too. Show the reviewer which expectations changed.

The author may have a good reason to change the rule. Keep the old check available so someone else can judge that decision. A second agent can also share the author’s assumptions, so give it a different job. For an undo feature, try “Find a way to lose someone’s work. Give me a case I can run. It’s fine if you can’t find one.”

## D3. Reviewable Changes

Show what changed for the user in a way that lets a reviewer judge each decision on its own.

*In practice:* A patch adds a computer opponent and changes who starts a rematch. Let the reviewer accept the opponent and keep the old rule that the loser starts.

Even a one-line change to a shared default can be hard to review. Show one game where the rules differ. If X starts and O wins, the old rule gives X the next opening move. The proposed rule alternates starters, so O would go first. On the next revision, show which of those decisions needs another look.
