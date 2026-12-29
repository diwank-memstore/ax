# D. Verification

## D1. Verifiability

Make the effects of a change visible so an agent can check them against what was asked for.

*In practice:* Import a file with three contacts, one of them a duplicate. Show which two were added and which one was skipped, and let the agent look up all three afterwards.

An import can report the right counts and still skip the wrong person. Make it easy to check the result while the change is small. When you report a check, say what it covered and what’s still untested. An empty result should say where it looked, as in “No contacts in the test account”, so an agent can tell that it’s signed in to the wrong one. If you’ve since changed how the importer handles duplicates, mention that alongside the earlier test result.

## D2. Independent Verification

The author of a change shouldn’t be able to make it pass by weakening the check.

*In practice:* If a patch changes a function and its tests, run the original tests against the new function too. Show the reviewer which expectations changed.

The author may have a good reason to change the rule. Keep the old check available so someone else can judge that decision. A test written from the code will agree with the code, even if both are wrong. A second agent can also share the author’s assumptions, so give it the original request and a different job. For an undo feature, try “Find a way to lose someone’s work. Give me a case I can run. It’s fine if you can’t find one.”

## D3. Reviewable Changes

Show what changed for the user in a way that lets a reviewer judge each decision on its own.

*In practice:* If a change adds a search box and also changes the default sort order, put them in separate commits, so a reviewer can accept one without the other.

Even a one-line change to a shared default can be hard to review, because the diff doesn’t show who it affects. Show the same list in the old order and the new one, so the reviewer can see what moved. When you revise the change, say what’s different since they last looked.
