# C. Change

## C1. Locality of Change

Keep the implementation of a shared rule in one place so you can change it without editing every caller.

*In practice:* Have the website and the app call the same function to work out the discount. Save the amount on the order so the receipt shows what the customer paid.

If the app has its own copy of the rule, an agent can update the website and miss the app. Even when it finds both copies, someone has to review both edits. Keeping the calculation in one place also lets other agents work on the checkout while the terms of a discount are still open.

## C2. Isolation of Work

Give agents a place to try changes without affecting other work or anyone using the product.

*In practice:* Give every test run a separate inbox. The agent can open a password reset email there and follow the link.

Two agents can run in separate copies of the code and still read each other’s mail or reset the same account. Check which services they share, including databases and queues. Once an email reaches a customer, deleting the test account won’t take it back.

## C3. Reversibility

Undoing one change should leave unrelated work intact.

*In practice:* Record the contacts added by an import. If someone asks to undo it a week later, show which of those contacts have been edited and let them keep those edits.

The import may have worked exactly as requested. Restoring last week’s backup would also wipe out a week of unrelated work. Keep enough information to undo the import on its own. When a step really can’t be undone, say so before anyone takes it.
