# Review a patch against the request

Run this from the checkout you want to review. Use the request the person gave you, including any follow-up that changes what they asked for. If the work spans two pull requests, choose a base before both changes.

```sh
ax slim main --goal "Replace the toolbar labels with small PNG icons."
```

This lists the tracked changes in scope. Check which files would leave the checkout. If you can share the request and the patch with OpenAI, set `OPENAI_API_KEY` outside the checkout and add `--ai`.

```sh
ax slim main --goal - --ai --html ../review.html --out ../review.json < ../request.txt
```

The draft groups examples by the words they refer to. An icon can look right and still be an SVG. Check the format in the source and the appearance in a browser. The model can miss a condition or cite a real line that fails to support its reading. The draft never approves a change or runs the target program.

Open the HTML file offline to see additional choices, where the patch makes them and what someone else might choose. Check the original request before asking for a decision. Silence leaves a choice open. A suggestion such as “perhaps use metadata” leaves room for another implementation. “Ask me before changing the format” reserves a decision.

## What goes to OpenAI

Without `--ai`, the command makes no model calls. With it, Astra extracts conditions from the request alone. The Decisions API classifies who can decide each one. Astra looks for examples in the patch that challenge the requested behavior, and separately looks for choices made in the patch without seeing the request. The Decisions API compares those questions with the request. A typical run uses three Responses calls and two Decisions calls. The report contains model names, call count and reported token use.

The comparison includes staged and unstaged changes to tracked files against the supplied Git revision, including deleted lines and two lines of context. It excludes untracked files, hidden paths, some sensitive filenames, and changes without textual hunks. A filename filter cannot find private values inside ordinary code. Up to 64 files and 60,000 bytes of Git diff fit in this prototype. Conditions and choices can cite added lines only. A change made solely by deleting code needs manual review.

Exit 0 means a preview or draft completed. Exit 3 means some files were outside an AI review or a stage lacked evidence or failed. Keep the partial results. Exit 2 indicates a usage or execution error. No exit code means the patch is correct.
