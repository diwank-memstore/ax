# A. Discovery

## A1. Contextual Discovery

A tool’s documentation belongs where the agent is already looking, and it must say when the tool does not apply.

*In practice:* Next to the test command, write “Run the browser tests when you change a page. They take a few minutes, so you can skip them for other changes.”

Say what each command covers and whether it reaches an external service, so that the agent can choose before running anything. If the tool is slow or only fits some cases, say that too, since the agent would otherwise find out by trying it.

## A2. Sensible Defaults

The obvious first command should run with no flags, environment variables or config files.

*In practice:* Have the usual test command run the local tests on a fresh checkout. List any checks that need a separate service and say how to run them.

If the command that looks right needs a config file first, an agent may skip the check or write its own version of it. Pick defaults that suit most changes, and print which ones were used. The flags are still there for the cases that need something else.

## A3. Least Astonishment

A familiar name promises familiar behavior, so any departure has to be declared at the point of use.

*In practice:* If a delete command archives an item, say so in the first line of its help text.

An agent that recognizes a command may run it without reading the help. Explain any differences at the start of the help text or docstring. If a difference affects the result, show it in the output too. For example, delete report.csv could print “Archived report.csv”.
