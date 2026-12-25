# Review a patch against the request

Run this from the checkout you want to review. Use the request the person gave you, including any follow-up that changes what they asked for. If the work spans two pull requests, choose a base before both changes.

```sh
jibe slim main --goal "Replace the toolbar labels with small PNG icons."
```

This lists the tracked changes in scope. Check which files would leave the checkout. If you can share the request and the patch with OpenAI, set `OPENAI_API_KEY` outside the checkout and add `--ai`.

```sh
jibe slim main --goal - --ai --html ../review.html --out ../review.json < ../request.txt
```

The draft groups examples by the words they refer to. An icon can look right and still be an SVG. Check the format in the source and the appearance in a browser. The model can miss a condition or cite a real line that fails to support its reading. The draft never approves a change or runs the target program.

If the request says to ask before changing something, the draft looks for that change in the patch. **Approval needed** comes with an example and the line that makes the change. “No change found” means the model looked and saw nothing, so it can still be wrong. “Not checked” means the step failed, or the patch only removes lines and there is nothing to cite.

Open the HTML file offline to see additional choices, where the patch makes them and what someone else might choose. Check the original request before asking for a decision. Silence leaves a choice open. A suggestion such as “perhaps use metadata” leaves room for another implementation. “Ask me before changing the format” reserves a decision.

## What goes to OpenAI

Without `--ai`, the command makes no model calls. With it, Astra extracts conditions from the request alone. The Decisions API classifies who can decide each one. Astra looks for examples in the patch that challenge the requested behavior or make a decision the owner reserved. It separately lists choices made in the patch without seeing the request, so the request may already settle some of them. A typical run uses three Responses calls and one Decisions call. The report contains model names, call count and reported token use.

The comparison includes staged and unstaged changes to tracked files against the supplied Git revision, including deleted lines and two lines of context. It excludes untracked files, hidden paths, some sensitive filenames, files where either version contains a private key or a common kind of access token, and changes without textual hunks. It can't recognize a password or a private value in ordinary code, so check the list of files first. Up to 64 files and 60,000 bytes of Git diff fit in this prototype. Conditions and choices can cite added lines only. A change made solely by deleting code needs manual review.

Exit 0 means a preview or draft completed. Exit 3 means some files were outside an AI review or a stage lacked evidence or failed. Keep the partial results. Exit 2 indicates a usage or execution error. No exit code means the patch is correct.

## Check the reviewer's example

A reviewer checks whether a new comment collector exists. Even an empty file passes. The reviewer then calls the collector and prints the comments it returns. Now you can spot a missing comment, but `--expect different` still passes if the collector returns an empty list and the old version prints “unavailable”.

The optional stop hook asks the reviewer to run an example with `jibe try`. It asks the Decisions API three questions about that example in one call.

1. Does the example observe something the person asked for?
2. Would a plausible mistake change the observation?
3. Would that mistake fail the check?

The third question depends on `--expect`. With `same`, the old output is the reference, so printing a value is enough if the request wants it kept. Otherwise the example needs an assertion of its own.

If the example passes on the base and fails on the patch, the hook tells you and keeps it. Asking for another example could hide the failure. If the example falls short, the reviewer gets one more attempt. In the collector example, the reviewer could include one visible comment and one hidden comment and fail unless only the visible one comes back. A model assessment can be wrong. It never approves the patch.

### Run one review

Use a clean, trusted checkout and a dedicated terminal session with Node 24, Git and the AX plugin. Review and trust its hooks in your client. Set `AX_PLUGIN_ROOT` to the installed AX plugin directory. Keep the original request outside the checkout. Set `OPENAI_API_KEY` in the environment that runs the hook.

Only opt in if the request and any example the agent writes can go to OpenAI. The hook sends the original request and the probe source, and the questions show whether you used `--expect same`. Each text input is limited to 16,000 bytes. The hook omits captured output, errors, saved decisions and the rest of the patch. A probe can itself contain private data. The agent runs the probe without a sandbox.

From the repository root, run:

```sh
review=$(node "$AX_PLUGIN_ROOT/hooks/start.mjs" main < ../request.txt) &&
  JIBE_TRY_REVIEW="$review" codex
```

For Claude Code, replace `codex` with `claude`. Ask for a slim review against the same base with the same request. Use one reviewer per session. The hook listens for both `Stop` and `SubagentStop`. It checks the directory, clean working tree, pinned head and merge base. It skips other directories. The hook reads the agent's JSON report and never executes its source.

After the session, inspect `$review`. Each submitted report and assessment has an attempt number. The hook assesses at most two reports, with one call each. A missing key or API failure leaves the assessment unavailable. An incomplete run gets no model judgment. If a case works only on the patch, report what ran and which comparison is missing. A useful probe can still leave other checks unresolved.

Use a fresh directory for every review. The local report is supplied by the agent. The hook cannot authenticate it or catch an agent that overwrites an earlier result before stopping. Only the reports present at stop time are preserved. The directory contains the request, probe and local output. Remove it when you no longer need the record.
