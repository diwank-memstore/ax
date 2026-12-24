# B. Specification

## B1. Locality of Rules

A rule should live once, beside the code it governs, not in a wiki or in five copies.

*In practice:* Put the password rules in a comment above the code that checks them, and link to that comment from the wiki.

When the same rule is written in five places, somebody eventually updates four of them, and an agent can’t tell which one is current. Keeping it next to the code also means that an agent with a small task only has to read a small part of the repository. Give the rule a name that can be searched for, since file paths and line numbers change.

## B2. Taste by Example

Show the agent work you like and work you don’t, since a description of good taste rarely gets it there.

*In practice:* In AGENTS.md, link to a paragraph you kept and one you turned down. Explain what made you pick one over the other.

“Make it clean and modern” means something different to everyone, and an agent will usually answer it with whatever was most common in its training. Two or three examples of each kind are enough to start with. Add to them when you turn something down, and replace them once everything starts to look like the examples.

## B3. Explicit Decision Boundaries

Record which decisions are settled, which the agent may make and when it should ask.

*In practice:* In the search module, write “The owner requires offline search. You can replace the index. Ask before adding a background service.”

An agent working on startup time needs to know that offline search is a requirement and the index can be replaced. Record who made the decision and where it applies, since an agreement for desktop search may leave mobile search undecided.
