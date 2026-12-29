# E. Continuity

## E1. Idempotent Recovery

A workflow that fails halfway should be safe to run again from the start.

*In practice:* Have a setup script check what already exists before creating anything, so a second run does no harm.

Agents get interrupted, and the next one often doesn’t know how far the last one got. Leftover files, half-finished updates and programs that are still running can all look like bugs in the code. Some steps can’t be repeated safely, like sending an email or charging a card, so keep a record of those as they happen. If a job is still going, say whether waiting will help, since “Preparing” could mean that it’s next in line or that it was turned down an hour ago.

## E2. Structured Handoffs

The next reader needs the state, the constraints, the failed paths and the next step.

*In practice:* In the pull request, write “The list still takes five seconds to load. Caching showed stale results, which we can’t ship. Try loading the first page on its own. It’s done when the list opens within a second and shows an item you’ve just added.”

A later agent can see the code but may not know why an approach was rejected. Record what remains open and what to do first, and keep the note current in case the session ends early. Say which decisions have been built and which results still hold, since a release that was checked last week may have been rolled back. Once the work lands, update or delete the note so it does not mislead a later reader.

## E3. Encode Lessons

When you fix a bug, make sure a test that catches it runs on the next related change, and keep the tools you’d use again.

*In practice:* If an import drops the last row of a large file, check for that row in a test you already have, or add one. Confirm that the test fails without the fix, and that it runs whenever someone changes the importer. Keep the script that generated the file if it would help test other imports.

The next agent can run the test without knowing the history of the bug. It can also use the script to try a file twice as large. Put a short example of how to run it beside the test, and try it from a clean checkout. If you had to work out something that wasn’t written down, write it where you first looked for it.
